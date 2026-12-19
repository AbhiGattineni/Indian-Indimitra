// Server-side order email notifications.
//
// Two triggers, both over the EmailJS REST API. The EmailJS PRIVATE key is read
// from Secret Manager and never leaves the server — no email secret is ever
// shipped to the browser.
//   1. onNewOrderEmail   (order created) -> operators (seller + FDMs + admins)
//                                            AND an order confirmation to the customer.
//   2. onOrderStatusEmail(order updated) -> the customer, whenever status changes
//                                            (accepted / shipped / delivered / cancelled).
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { setGlobalOptions } = require('firebase-functions/v2');
const logger = require('firebase-functions/logger');
const admin = require('firebase-admin');

admin.initializeApp();
setGlobalOptions({ region: 'us-central1', maxInstances: 5 });

// Only the private key is a real secret -> Secret Manager. The service id,
// public key and template id are not sensitive (public key is public by
// design), so they live in functions/.env as plain params.
const EMAILJS_PRIVATE_KEY = defineSecret('EMAILJS_PRIVATE_KEY');
const EMAILJS_SERVICE_ID = defineString('EMAILJS_SERVICE_ID');
const EMAILJS_PUBLIC_KEY = defineString('EMAILJS_PUBLIC_KEY');
const EMAILJS_TEMPLATE_ID = defineString('EMAILJS_TEMPLATE_ID');

// Admin addresses that always receive a backup copy of every order, on top of
// the store's seller and any assigned Forward Deployment Managers.
const ADMIN_BACKUP = ['anddhensoftware@gmail.com', 'anddhenconsulting@gmail.com'];

const money = (n, currency = 'INR') =>
  new Intl.NumberFormat(currency === 'USD' ? 'en-US' : 'en-IN', {
    style: 'currency',
    currency: currency === 'USD' ? 'USD' : 'INR',
    minimumFractionDigits: currency === 'USD' ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(Number(n || 0));

const orderCur = (order) => (order?.currency === 'USD' || order?.storeType === 'us_grocery' ? 'USD' : 'INR');

const grams = (i) => Number(i.grams) || 1000;
const weightLabel = (g) => (g >= 1000 ? `${g / 1000} kg` : `${g} g`);
const itemUnitLabel = (i) => {
  if (i.unitType === 'piece') return 'Each';
  if (i.unitType === 'volume') {
    const ml = Number(i.milliliters) || 1000;
    return ml >= 1000 ? `${ml / 1000} L` : `${ml} ml`;
  }
  return weightLabel(grams(i));
};

function itemsText(items = [], currency = 'INR') {
  return items
    .map((i) => {
      const unitFactor = i.unitType === 'piece' ? 1 : ((Number(i.unitType === 'volume' ? i.milliliters : i.grams) || 1000) / 1000);
      const total = i.lineTotal ?? i.price * unitFactor * i.qty;
      return `  - ${i.name} (${itemUnitLabel(i)}) x ${i.qty}  =  ${money(total, currency)}`;
    })
    .join('\n');
}

// Human label for a stored payment-method value.
const paymentLabel = (m) => (m === 'COD' ? 'Cash payment' : m || 'Cash payment');

function fullAddress(order) {
  const a = order.shippingAddress || {};
  return `${a.line || ''}, ${a.city || ''} - ${a.pincode || ''}`;
}

// Scalar template params shared by every email. `to_email`, `email_subject`
// and `order_details` are overridden per message.
function baseParams(order, orderId, customerEmail) {
  const a = order.shippingAddress || {};
  const cur = orderCur(order);
  return {
    order_id: orderId,
    order_short_id: orderId.slice(0, 6),
    store_name: order.storeName || '',
    customer_email: customerEmail || '',
    customer_phone: a.phone || '',
    payment_method: paymentLabel(order.paymentMethod),
    order_total: money(order.total, cur),
    delivery_address: fullAddress(order),
  };
}

// The full operations-facing summary (includes customer contact + margins).
function operatorDetails(order, orderId, customerEmail) {
  const a = order.shippingAddress || {};
  const cur = orderCur(order);
  return [
    `New order #${orderId.slice(0, 6)} placed at ${order.storeName || 'the store'}.`,
    '',
    'Items:',
    itemsText(order.items, cur),
    '',
    `Subtotal:  ${money(order.subtotal, cur)}`,
    `Shipping:  ${money(order.shippingFee, cur)}`,
    `Tax:       ${money(order.taxAmount, cur)}`,
    `Total:     ${money(order.total, cur)}`,
    `Payment:   ${paymentLabel(order.paymentMethod)}`,
    '',
    'Customer:',
    `  Email:   ${customerEmail || '-'}`,
    `  Phone:   ${a.phone || '-'}`,
    `  Address: ${fullAddress(order)}`,
    '',
    `Order ID: ${orderId}`,
  ].join('\n');
}

// Customer-facing order summary block (no internal margins/contact dump).
function customerSummary(order, orderId) {
  const cur = orderCur(order);
  return [
    'Order summary:',
    itemsText(order.items, cur),
    '',
    `Total:     ${money(order.total, cur)}`,
    `Payment:   ${paymentLabel(order.paymentMethod)}`,
    `Delivery:  ${fullAddress(order)}`,
    '',
    `Order ID: ${orderId}`,
  ].join('\n');
}

// Confirmation sent to the customer the moment they place an order.
function customerConfirmation(order, orderId) {
  const store = order.storeName || 'the store';
  return [
    `Thank you for your order at ${store}!`,
    `We've received order #${orderId.slice(0, 6)} and will start preparing it.`,
    "We'll email you as it's accepted, shipped, and delivered.",
    '',
    customerSummary(order, orderId),
  ].join('\n');
}

// Per-status customer messaging. Keys mirror ORDER_STATUS in src/lib/constants.js.
const STATUS_WORD = {
  accepted: 'accepted',
  shipped: 'shipped',
  in_transit: 'in transit',
  delivered: 'delivered',
  cancelled: 'cancelled',
  placed: 'received',
};

function statusMessage(status, order) {
  const store = order.storeName || 'the store';
  switch (status) {
    case 'accepted':
      return `Good news! ${store} has accepted your order and is preparing it.`;
    case 'shipped':
      return `Your order from ${store} has been shipped and will be handed to the courier shortly.`;
    case 'in_transit': {
      const s = order.shipment || {};
      const bits = [`Your order from ${store} is on its way.`];
      if (s.courierName) bits.push(`Courier: ${s.courierName}`);
      if (s.trackingNumber) bits.push(`Tracking #: ${s.trackingNumber}`);
      if (s.trackingUrl) bits.push(`Track it: ${s.trackingUrl}`);
      return bits.join('\n');
    }
    case 'delivered':
      return `Your order from ${store} has been delivered. We hope you enjoy it!`;
    case 'cancelled':
      return `Your order from ${store} has been cancelled. If this is unexpected, please reply to this email or contact the store.`;
    default:
      return `Your order from ${store} has an update.`;
  }
}

// Body for a customer status-change email.
function customerStatusBody(status, order, orderId) {
  return [statusMessage(status, order), '', customerSummary(order, orderId)].join('\n');
}

// Resolve a user's email from their Firestore profile, falling back to Auth.
async function resolveEmail(uid) {
  if (!uid) return '';
  try {
    const doc = await admin.firestore().collection('users').doc(uid).get();
    const email = doc.exists ? doc.data().email : '';
    if (email) return email;
  } catch (e) {
    logger.warn(`Could not read profile for ${uid}`, e);
  }
  try {
    const u = await admin.auth().getUser(uid);
    return u.email || '';
  } catch (e) {
    logger.warn(`Could not resolve Auth email for ${uid}`, e);
    return '';
  }
}

// The customer's email: prefer what's stored on the order, else the Auth record.
async function resolveCustomerEmail(order) {
  if (order.customerEmail) return order.customerEmail;
  if (order.customerUid) {
    try {
      const u = await admin.auth().getUser(order.customerUid);
      return u.email || '';
    } catch (e) {
      logger.warn(`Could not resolve customer email for ${order.customerUid}`, e);
    }
  }
  return '';
}

// Operator recipients: seller (owner) + assigned FDMs + admin backups.
// De-duplicated; empty/unresolvable addresses are dropped.
async function operatorRecipients(order) {
  const emails = [...ADMIN_BACKUP];
  if (order.storeId) {
    try {
      const storeDoc = await admin.firestore().collection('stores').doc(order.storeId).get();
      if (storeDoc.exists) {
        const store = storeDoc.data();
        const uids = [store.ownerUid, ...(store.fdmUids || [])].filter(Boolean);
        const resolved = await Promise.all(uids.map(resolveEmail));
        emails.push(...resolved);
      }
    } catch (e) {
      logger.warn(`Could not resolve store recipients for ${order.storeId}`, e);
    }
  }
  const seen = new Set();
  return emails.filter((e) => {
    const key = (e || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Send one EmailJS message. `subject` drives the template's {{email_subject}}
// (set the template Subject field to {{email_subject}} for this to take effect;
// otherwise the template's own subject is used and this is ignored).
async function sendEmail({ toEmail, subject, details, order, orderId, customerEmail, tag }) {
  const body = {
    service_id: EMAILJS_SERVICE_ID.value(),
    template_id: EMAILJS_TEMPLATE_ID.value(),
    user_id: EMAILJS_PUBLIC_KEY.value(),
    accessToken: EMAILJS_PRIVATE_KEY.value(),
    template_params: {
      ...baseParams(order, orderId, customerEmail),
      to_email: toEmail,
      email_subject: subject,
      order_details: details,
    },
  };
  try {
    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      logger.error(`EmailJS ${tag} to ${toEmail} failed (${res.status}): ${text}`);
    } else {
      logger.info(`${tag} email sent to ${toEmail} for ${orderId}`);
    }
  } catch (e) {
    logger.error(`EmailJS ${tag} error to ${toEmail} for ${orderId}`, e);
  }
}

// ---- Trigger 1: new order ----
exports.onNewOrderEmail = onDocumentCreated(
  { document: 'orders/{orderId}', secrets: [EMAILJS_PRIVATE_KEY] },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const order = snap.data();
    const orderId = event.params.orderId;

    const customerEmail = await resolveCustomerEmail(order);
    const store = order.storeName || 'the store';
    const short = orderId.slice(0, 6);

    // Operators: seller + FDMs + admin backups.
    const operators = await operatorRecipients(order);
    logger.info(`Order ${orderId}: operators = ${operators.join(', ')}; customer = ${customerEmail || '(none)'}`);
    for (const toEmail of operators) {
      await sendEmail({
        toEmail,
        subject: `New order ${short} at ${store}`,
        details: operatorDetails(order, orderId, customerEmail),
        order, orderId, customerEmail, tag: 'new-order(operator)',
      });
    }

    // Customer confirmation (skip if they're also an operator, to avoid a dupe).
    if (customerEmail && !operators.some((e) => e.toLowerCase() === customerEmail.toLowerCase())) {
      await sendEmail({
        toEmail: customerEmail,
        subject: `Order ${short} confirmed — ${store}`,
        details: customerConfirmation(order, orderId),
        order, orderId, customerEmail, tag: 'new-order(customer)',
      });
    }
  }
);

// ---- Trigger 2: status change ----
exports.onOrderStatusEmail = onDocumentUpdated(
  { document: 'orders/{orderId}', secrets: [EMAILJS_PRIVATE_KEY] },
  async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    if (!before || !after) return;
    if (before.status === after.status) return; // only react to status changes

    const orderId = event.params.orderId;
    const status = after.status;
    const store = after.storeName || 'the store';
    const short = orderId.slice(0, 6);

    const customerEmail = await resolveCustomerEmail(after);
    if (!customerEmail) {
      logger.warn(`Order ${orderId} -> ${status}: no customer email to notify`);
      return;
    }

    logger.info(`Order ${orderId}: status ${before.status} -> ${status}; notifying ${customerEmail}`);
    await sendEmail({
      toEmail: customerEmail,
      subject: `Your order ${short} is ${STATUS_WORD[status] || status} — ${store}`,
      details: customerStatusBody(status, after, orderId),
      order: after, orderId, customerEmail, tag: `status(${status})`,
    });
  }
);

// ---- Trigger 3 (callable): refresh live carrier tracking for an order ----
// Currently MOCKED — there are no UPS Developer API credentials configured
// yet. Once they exist: bind them with defineSecret('UPS_CLIENT_ID') /
// defineSecret('UPS_CLIENT_SECRET'), add `secrets: [...]` to the onCall
// options below, and replace mockUpsTracking() with a real call to UPS's
// OAuth + Track API (https://developer.ups.com/api/reference#tag/Tracking).
function mockUpsTracking(trackingNumber) {
  return {
    mocked: true,
    trackingNumber,
    statusDescription: 'In Transit',
    statusCode: 'IT',
    events: [
      { description: 'Shipment information received by UPS' },
      { description: 'Package in transit' },
    ],
    lastCheckedAt: new Date().toISOString(),
  };
}

exports.refreshUpsTracking = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in required.');

  const orderId = request.data?.orderId;
  if (!orderId) throw new HttpsError('invalid-argument', 'orderId is required.');

  const orderRef = admin.firestore().doc(`orders/${orderId}`);
  const orderSnap = await orderRef.get();
  if (!orderSnap.exists) throw new HttpsError('not-found', 'Order not found.');
  const order = orderSnap.data();

  // Only admin, or an FDM assigned to this order's store, may refresh tracking.
  const callerSnap = await admin.firestore().doc(`users/${request.auth.uid}`).get();
  const role = callerSnap.data()?.role;
  let allowed = role === 'admin';
  if (!allowed && role === 'fdm') {
    const storeSnap = await admin.firestore().doc(`stores/${order.storeId}`).get();
    allowed = (storeSnap.data()?.fdmUids || []).includes(request.auth.uid);
  }
  if (!allowed) throw new HttpsError('permission-denied', 'Only admin or an assigned FDM may refresh tracking.');

  const trackingNumber = order.shipment?.trackingNumber;
  if (!trackingNumber) throw new HttpsError('failed-precondition', 'This order has no tracking number yet.');

  const tracking = mockUpsTracking(trackingNumber);
  await orderRef.update({ 'shipment.upsTracking': tracking });
  logger.info(`Order ${orderId}: refreshed (mocked) UPS tracking by ${request.auth.uid}`);
  return tracking;
});

// ---- Trigger 3: new NRI service request -> email the admin team ----
exports.onServiceRequestEmail = onDocumentCreated(
  { document: 'serviceRequests/{id}', secrets: [EMAILJS_PRIVATE_KEY] },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const r = snap.data();
    const id = event.params.id;

    const details = [
      'New NRI service request',
      '',
      `Name:     ${r.name || '-'}`,
      `Email:    ${r.email || '-'}`,
      `Phone:    ${r.phone || '-'}`,
      `Country:  ${r.country || '-'}`,
      `City:     ${r.city || '-'}`,
      `Services: ${(r.services || []).join(', ') || '-'}`,
      `Timeline: ${r.timeline || '-'}`,
      `Budget:   ${r.budget || '-'}`,
      '',
      'Details:',
      r.details || '-',
      '',
      `Request ID: ${id}`,
    ].join('\n');
    const subject = `New service request — ${r.name || 'NRI'}`;

    for (const toEmail of ADMIN_BACKUP) {
      const body = {
        service_id: EMAILJS_SERVICE_ID.value(),
        template_id: EMAILJS_TEMPLATE_ID.value(),
        user_id: EMAILJS_PUBLIC_KEY.value(),
        accessToken: EMAILJS_PRIVATE_KEY.value(),
        template_params: {
          to_email: toEmail,
          email_subject: subject,
          order_details: details,
          store_name: 'NRI Services',
          order_short_id: id.slice(0, 6),
        },
      };
      try {
        const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          logger.error(`service-request email to ${toEmail} failed (${res.status}): ${await res.text()}`);
        } else {
          logger.info(`service-request email sent to ${toEmail} for ${id}`);
        }
      } catch (e) {
        logger.error(`service-request email error to ${toEmail} for ${id}`, e);
      }
    }
  }
);

// ---------------------------------------------------------------------------
// claimPendingStores: an admin can onboard a store for an email that has no
// account yet (pendingStoreOwners/{email} -> storeIds). When that person signs
// in with the email -- verified, so nobody can claim it by just typing the
// address into a sign-up form -- link the stores to them, re-own any products
// an FDM added meanwhile, and promote a customer to seller.
exports.claimPendingStores = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in required.');
  const { uid, token } = request.auth;
  const email = (token.email || '').trim().toLowerCase();
  if (!email || token.email_verified !== true) return { claimed: 0 };

  const db = admin.firestore();
  const pendingRef = db.doc(`pendingStoreOwners/${email}`);
  const pending = await pendingRef.get();
  if (!pending.exists) return { claimed: 0 };

  let claimed = 0;
  for (const storeId of pending.data().storeIds || []) {
    const storeRef = db.doc(`stores/${storeId}`);
    const store = await storeRef.get();
    if (!store.exists) continue;
    const owner = store.data().ownerUid;
    if (owner && owner !== uid) continue; // someone else already owns it
    if (!owner) await storeRef.update({ ownerUid: uid });
    const products = await db.collection('products').where('storeId', '==', storeId).get();
    let batch = db.batch();
    let n = 0;
    for (const p of products.docs) {
      if (p.data().ownerUid === uid) continue;
      batch.update(p.ref, { ownerUid: uid });
      n += 1;
      if (n % 400 === 0) { await batch.commit(); batch = db.batch(); }
    }
    await batch.commit();
    claimed += 1;
  }

  if (claimed) {
    // A brand-new account's profile is created by the client at the same
    // moment; wait briefly for it rather than racing it.
    const userRef = db.doc(`users/${uid}`);
    let user = await userRef.get();
    for (let i = 0; i < 8 && !user.exists; i += 1) {
      await new Promise((r) => setTimeout(r, 750));
      user = await userRef.get();
    }
    if (!user.exists) {
      // Keep the pending entry so the next sign-in finishes the job.
      logger.warn(`claimPendingStores: no profile yet for ${uid}; will retry next sign-in`);
      return { claimed };
    }
    if (user.data().role === 'customer') await userRef.update({ role: 'seller' });
  }
  await pendingRef.delete();
  logger.info(`claimPendingStores: ${email} (${uid}) claimed ${claimed} store(s)`);
  return { claimed };
});
