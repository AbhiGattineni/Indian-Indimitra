// Firestore data-access helpers, grouped by collection.
// Keep all direct Firestore calls here so pages stay declarative.
import {
  collection,
  doc,
  addDoc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  arrayUnion,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './config';
import { ROLES, STORE_STATUS, PRODUCT_STATUS, ORDER_STATUS, PAYMENT_METHOD } from '../lib/constants';
import { normalizeShippingRates } from '../lib/shipping';

/* ---------------- Users ---------------- */
export async function getUserProfile(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listUsers() {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Admin-only (enforced by rules): change a user's role.
export async function setUserRole(uid, role) {
  await updateDoc(doc(db, 'users', uid), { role });
}

export async function getUserByEmail(email) {
  const snap = await getDocs(query(collection(db, 'users'), where('email', '==', email)));
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
}

export async function listUsersByRole(role) {
  const snap = await getDocs(query(collection(db, 'users'), where('role', '==', role)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Admin-only (rules): remember that a store is waiting for the account with
// this email. Kept out of the public stores doc so the email isn't exposed.
export async function addPendingStoreOwner(email, storeId) {
  await setDoc(doc(db, 'pendingStoreOwners', email.trim().toLowerCase()), {
    storeIds: arrayUnion(storeId), createdAt: serverTimestamp(),
  }, { merge: true });
}

// Signed-in user: link any stores an admin created for their (verified) email.
const claimPendingStoresFn = httpsCallable(functions, 'claimPendingStores');
export async function claimPendingStores() {
  const res = await claimPendingStoresFn();
  return res.data?.claimed || 0;
}

/* ---------------- Platform config ---------------- */
export async function getPlatformConfig() {
  const snap = await getDoc(doc(db, 'platformConfig', 'global'));
  return snap.exists() ? snap.data() : { commissionRate: 0, taxRate: 0, currency: 'INR' };
}

export async function setPlatformConfig(data) {
  await setDoc(doc(db, 'platformConfig', 'global'), data, { merge: true });
}

/* ---------------- Shipping rates (international, per-country weight/tier chart) --- */
export async function getShippingRates() {
  const snap = await getDoc(doc(db, 'platformConfig', 'shippingRates'));
  return normalizeShippingRates(snap.exists() ? snap.data() : null);
}

export async function setShippingRates(data, updatedByEmail) {
  await setDoc(doc(db, 'platformConfig', 'shippingRates'), {
    ...data,
    updatedAt: serverTimestamp(),
    updatedBy: updatedByEmail || '',
  }, { merge: true });
}

/* ---------------- Per-store categories (each store owns its own list) --- */
export async function listCategoriesByStore(storeId) {
  const snap = await getDocs(query(collection(db, 'categories'), where('storeId', '==', storeId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Unfiltered, for admin's cross-store product picker (Catalog.jsx), which
// needs every store's categories at once rather than one store at a time.
export async function listAllCategories() {
  const snap = await getDocs(collection(db, 'categories'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function createStoreCategory(storeId, name) {
  return addDoc(collection(db, 'categories'), {
    storeId, name, enabled: true, createdAt: serverTimestamp(),
  });
}
export async function updateCategory(id, data) {
  return updateDoc(doc(db, 'categories', id), data);
}

/* ---------------- Stores (seller storefronts) ---------------- */
export async function createStore(ownerUid, data) {
  return addDoc(collection(db, 'stores'), {
    ownerUid,
    approvalStatus: STORE_STATUS.PENDING,
    fdmUids: [],
    createdAt: serverTimestamp(),
    ...data,
  });
}
// Stores assigned to a Forward Deployment Manager.
export async function listStoresByFdm(uid) {
  const snap = await getDocs(
    query(collection(db, 'stores'), where('fdmUids', 'array-contains', uid))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Replace a store's assigned-FDM list (admin only, enforced by rules).
export async function setStoreFdmUids(storeId, fdmUids) {
  return updateDoc(doc(db, 'stores', storeId), { fdmUids });
}
export async function getStore(storeId) {
  const snap = await getDoc(doc(db, 'stores', storeId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}
export async function getStoreByOwner(ownerUid) {
  const snap = await getDocs(query(collection(db, 'stores'), where('ownerUid', '==', ownerUid)));
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
}
export async function listStores(statusFilter) {
  const base = collection(db, 'stores');
  const q = statusFilter ? query(base, where('approvalStatus', '==', statusFilter)) : base;
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function updateStore(storeId, data) {
  return updateDoc(doc(db, 'stores', storeId), data);
}

/* ---------------- Products (listings) ---------------- */
export async function createProduct(data) {
  return addDoc(collection(db, 'products'), {
    status: PRODUCT_STATUS.ACTIVE,
    createdAt: serverTimestamp(),
    ...data,
  });
}
export async function updateProduct(id, data) {
  return updateDoc(doc(db, 'products', id), data);
}
export async function deleteProduct(id) {
  return deleteDoc(doc(db, 'products', id));
}
export async function listAllProducts() {
  const snap = await getDocs(collection(db, 'products'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listActiveProducts() {
  const snap = await getDocs(
    query(collection(db, 'products'), where('status', '==', PRODUCT_STATUS.ACTIVE))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listProductsByStore(storeId) {
  const snap = await getDocs(query(collection(db, 'products'), where('storeId', '==', storeId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------------- Orders ---------------- */
export async function createOrder(data) {
  return addDoc(collection(db, 'orders'), {
    paymentMethod: PAYMENT_METHOD.COD,
    status: ORDER_STATUS.PLACED,
    // Immutable snapshot of items as placed, kept alongside the (editable)
    // `items` field so a later pre-acceptance edit can be diffed against it.
    originalItems: data.items,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...data,
  });
}
// Customer edits an order's items (and recomputed totals) while it's still
// `placed`, or Admin/FDM edits them at any status to handle an unavailable
// item — enforced by firestore.rules either way. Stamps `editedAt` so the UI
// knows to show the before/after diff.
export async function updateOrderItems(orderId, patch) {
  return updateDoc(doc(db, 'orders', orderId), {
    ...patch,
    editedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
// Full timestamped history of item edits (who, when, exact before/after) —
// separate from the order's own originalItems/items pair, which only shows
// the net change since the order was placed, not each individual edit.
export async function logOrderItemsEdit(orderId, entry) {
  return addDoc(collection(db, 'orders', orderId, 'itemsEditLog'), { ...entry, at: serverTimestamp() });
}
export async function listOrderItemsEditLog(orderId) {
  const snap = await getDocs(query(collection(db, 'orders', orderId, 'itemsEditLog'), orderBy('at', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Newest order first, by when it was placed (createdAt). Sorted here rather
// than with a Firestore orderBy so the where() queries don't need composite
// indexes. An order whose createdAt is missing sorts last.
const placedAtMs = (o) => o.createdAt?.toMillis?.() ?? 0;
const newestFirst = (orders) => orders.sort((a, b) => placedAtMs(b) - placedAtMs(a));

export async function listOrdersByCustomer(uid) {
  const snap = await getDocs(query(collection(db, 'orders'), where('customerUid', '==', uid)));
  return newestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}
export async function listOrdersByStore(storeId) {
  const snap = await getDocs(query(collection(db, 'orders'), where('storeId', '==', storeId)));
  return newestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}
export async function listAllOrders() {
  const snap = await getDocs(collection(db, 'orders'));
  return newestFirst(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
}
export async function updateOrder(orderId, data) {
  return updateDoc(doc(db, 'orders', orderId), { ...data, updatedAt: serverTimestamp() });
}

// Stamps a per-stage timestamp (acceptedAt/shippedAt/inTransitAt/deliveredAt/
// cancelledAt) alongside the status change, so the Analytics dashboards can
// compute time-in-status without re-reading each order's statusLog. `placed`
// has no stamp of its own -- createdAt already covers it.
const STATUS_TIMESTAMP_FIELD = {
  [ORDER_STATUS.ACCEPTED]: 'acceptedAt',
  [ORDER_STATUS.SHIPPED]: 'shippedAt',
  [ORDER_STATUS.IN_TRANSIT]: 'inTransitAt',
  [ORDER_STATUS.DELIVERED]: 'deliveredAt',
  [ORDER_STATUS.CANCELLED]: 'cancelledAt',
};
export async function updateOrderStatus(orderId, status, extra = {}) {
  const field = STATUS_TIMESTAMP_FIELD[status];
  return updateOrder(orderId, {
    status,
    ...(field ? { [field]: serverTimestamp() } : {}),
    ...extra,
  });
}

// Audit trail of order status changes — who changed it and when. Admin/FDM
// visibility only (enforced by firestore.rules).
export async function logOrderStatusChange(orderId, entry) {
  return addDoc(collection(db, 'orders', orderId, 'statusLog'), { ...entry, at: serverTimestamp() });
}
export async function listOrderStatusLog(orderId) {
  const snap = await getDocs(query(collection(db, 'orders', orderId, 'statusLog'), orderBy('at', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Fetches (currently mocked — see functions/index.js) live carrier tracking
// for an order's shipment and stores it on the order doc server-side.
const refreshUpsTrackingFn = httpsCallable(functions, 'refreshUpsTracking');
export async function refreshUpsTracking(orderId) {
  const res = await refreshUpsTrackingFn({ orderId });
  return res.data;
}

/* ---------------- Reviews (one per product+customer, doc id `${productId}_${uid}`) --- */
export async function getReview(id) {
  const snap = await getDoc(doc(db, 'reviews', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}
export async function listAllReviews() {
  const snap = await getDocs(collection(db, 'reviews'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listReviewsByProduct(productId) {
  const snap = await getDocs(query(collection(db, 'reviews'), where('productId', '==', productId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function listReviewsByStore(storeId) {
  const snap = await getDocs(query(collection(db, 'reviews'), where('storeId', '==', storeId)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// Every review this customer has left, across all products/orders — used to
// show "Edit review" instead of "Review order" once one exists.
export async function listReviewsByCustomer(uid) {
  const snap = await getDocs(query(collection(db, 'reviews'), where('customerUid', '==', uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function upsertReview(id, data) {
  return setDoc(doc(db, 'reviews', id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
}
export async function deleteReview(id) {
  return deleteDoc(doc(db, 'reviews', id));
}

/* ---------------- Order feedback (one per order; doc id = orderId; --- */
/* covers anything other than the items themselves — delivery, service, etc; */
/* admin/FDM-only visibility, enforced by firestore.rules) --------------- */
export async function getOrderFeedback(orderId) {
  const snap = await getDoc(doc(db, 'orderFeedback', orderId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}
// Admin-only in practice (see firestore.rules) — an unfiltered list query,
// unlike getOrderFeedback(orderId) which FDM can also call per-order.
export async function listAllOrderFeedback() {
  const snap = await getDocs(collection(db, 'orderFeedback'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
// A customer's own order feedback docs (rules permit this: customerUid ==
// auth.uid matches every doc the query can return) — same "Edit" purpose
// as listReviewsByCustomer above.
export async function listOrderFeedbackByCustomer(uid) {
  const snap = await getDocs(query(collection(db, 'orderFeedback'), where('customerUid', '==', uid)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function upsertOrderFeedback(orderId, data) {
  return setDoc(doc(db, 'orderFeedback', orderId), { ...data, updatedAt: serverTimestamp() }, { merge: true });
}
export async function deleteOrderFeedback(orderId) {
  return deleteDoc(doc(db, 'orderFeedback', orderId));
}

/* ---------------- Addresses (subcollection of user) ---------------- */
export async function listAddresses(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'addresses'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export async function addAddress(uid, data) {
  return addDoc(collection(db, 'users', uid, 'addresses'), data);
}
export async function deleteAddress(uid, addressId) {
  return deleteDoc(doc(db, 'users', uid, 'addresses', addressId));
}

/* ---------------- Cart (subcollection of user; single active cart per user) --- */
// A cart is always scoped to one store at a time (client-side rule), so it's
// stored as a single doc rather than one-per-store — lets a signed-in user
// pick up the exact same cart on any other browser/device after logging in.
export async function getCart(uid) {
  const snap = await getDoc(doc(db, 'users', uid, 'cart', 'current'));
  return snap.exists() ? snap.data() : null;
}
export async function saveCart(uid, cart) {
  return setDoc(doc(db, 'users', uid, 'cart', 'current'), {
    ...cart,
    updatedAt: serverTimestamp(),
  });
}
export async function clearCart(uid) {
  return deleteDoc(doc(db, 'users', uid, 'cart', 'current'));
}

/* ---------------- Service requests (NRI services lead form) ---------------- */
// Public lead form — anyone can submit; only admins can read/manage (rules).
export async function createServiceRequest(data) {
  return addDoc(collection(db, 'serviceRequests'), {
    ...data,
    status: 'new',
    createdAt: serverTimestamp(),
  });
}
export async function listServiceRequests() {
  const snap = await getDocs(query(collection(db, 'serviceRequests'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------------- Demand & expansion logs (ZIP checks + product searches) --- */
const LOCAL_DEMAND_KEY = 'indimitraDemandLogsFallback';

function readLocalDemandLogs() {
  try {
    const raw = localStorage.getItem(LOCAL_DEMAND_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function appendLocalDemandLog(payload) {
  try {
    const prev = readLocalDemandLogs();
    const entry = {
      id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ...payload,
      createdAtMs: Date.now(),
      localFallback: true,
    };
    localStorage.setItem(LOCAL_DEMAND_KEY, JSON.stringify([entry, ...prev].slice(0, 250)));
  } catch { /* ignore */ }
}

// Public append-only event logger: records every entered US ZIP/PIN code
// (whether serviceable or not), in-store product searches (with ZIP & result
// count), and unserved-ZIP item wishlists so Admin can plan expansion.
export async function logDemandEvent(data) {
  const q = String(data?.query || '').trim().slice(0, 200);
  const payload = {
    type: data?.type || 'zip_check', // 'zip_check' | 'product_search' | 'wishlist_request'
    zipCode: String(data?.zipCode || '').trim().slice(0, 16),
    query: q,
    queryLower: q.toLowerCase(),
    storeId: String(data?.storeId || ''),
    storeName: String(data?.storeName || ''),
    storeType: String(data?.storeType || ''),
    deliverable: Boolean(data?.deliverable),
    matchedCount: Number(data?.matchedCount || 0),
    customerUid: String(data?.customerUid || ''),
    customerEmail: String(data?.customerEmail || ''),
  };
  try {
    await addDoc(collection(db, 'demandLogs'), {
      ...payload,
      createdAt: serverTimestamp(),
    });
  } catch (e) {
    // If firestore.rules hasn't been deployed yet during local testing, retain
    // the event locally so customer UX never breaks and local Admin still sees it.
    appendLocalDemandLog(payload);
  }
}

export async function listDemandLogs(maxCount = 500) {
  const local = readLocalDemandLogs().map((d) => ({
    ...d,
    createdAt: d.createdAtMs ? new Date(d.createdAtMs) : null,
  }));
  try {
    const snap = await getDocs(
      query(collection(db, 'demandLogs'), orderBy('createdAt', 'desc'), limit(maxCount))
    );
    const remote = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return [...remote, ...local];
  } catch (e) {
    if (local.length > 0) return local;
    throw e;
  }
}

export async function deleteDemandLog(id) {
  if (String(id).startsWith('local_')) {
    try {
      const next = readLocalDemandLogs().filter((x) => x.id !== id);
      localStorage.setItem(LOCAL_DEMAND_KEY, JSON.stringify(next));
    } catch { /* ignore */ }
    return;
  }
  await deleteDoc(doc(db, 'demandLogs', id));
}
