// Shared enums/constants mirrored in firestore.rules where relevant.

// The one account auto-promoted to admin on first sign-in — no manual
// Firebase console step needed. Mirrored in firestore.rules as SUPER_ADMIN_EMAIL.
export const SUPER_ADMIN_EMAIL = 'anddhensoftware@gmail.com';

export const ROLES = {
  CUSTOMER: 'customer',
  SELLER: 'seller',
  // Forward Deployment Manager — Indimitra-side rep who fully runs one or more
  // assigned businesses (assigned by admin via store.fdmUids).
  FDM: 'fdm',
  ADMIN: 'admin',
};

// Human labels for roles (used in admin UI + menus).
export const ROLE_LABELS = {
  customer: 'Customer',
  seller: 'Seller',
  fdm: 'Forward Deployment Manager',
  admin: 'Admin',
};

export const STORE_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

// Soft visibility toggle: delisting a store hides it from customers without
// deleting it (so past orders, reviews, and analytics remain intact).
// Legacy stores without `listed` default to true.
export function isStoreListed(store) {
  return store?.listed !== false;
}

// Store business line: existing stores (without `storeType`) default to
// INDIAN_PRODUCTS so legacy data requires zero migration.
export const STORE_TYPES = {
  INDIAN_PRODUCTS: 'indian_products',
  US_GROCERY: 'us_grocery',
};

export const STORE_TYPE_LABELS = {
  indian_products: 'Indian Products Delivery',
  us_grocery: 'US Grocery Delivery',
};

export function storeTypeOf(store) {
  return store?.storeType === STORE_TYPES.US_GROCERY
    ? STORE_TYPES.US_GROCERY
    : STORE_TYPES.INDIAN_PRODUCTS;
}

export function isUsGroceryStore(store) {
  return storeTypeOf(store) === STORE_TYPES.US_GROCERY;
}

export function storeCurrency(storeOrOrder) {
  if (storeOrOrder?.currency === 'USD' || storeOrOrder?.currency === 'INR') {
    return storeOrOrder.currency;
  }
  return isUsGroceryStore(storeOrOrder) ? 'USD' : 'INR';
}

export function currencySymbol(currency = 'INR') {
  return currency === 'USD' ? '$' : '₹';
}

export const PRODUCT_STATUS = {
  ACTIVE: 'active',
  UNLISTED: 'unlisted',
};

// How a product is sold. Drives the customer-facing quantity selector
// (weight/volume get the 250/500/1000 tier buttons, piece gets a plain
// count) and what "per selling unit" means for its price/margin.
export const UNIT_TYPES = [
  { value: 'weight', label: 'Weight (kg)', shortLabel: 'kg' },
  { value: 'piece', label: 'Piece (count)', shortLabel: 'piece' },
  { value: 'volume', label: 'Volume (liter)', shortLabel: 'L' },
];
export function unitTypeShortLabel(unitType) {
  return UNIT_TYPES.find((u) => u.value === unitType)?.shortLabel || 'kg';
}

// Order lifecycle: placed -> accepted -> shipped -> in_transit -> delivered
// (or cancelled, branching off placed/accepted). "Shipped" = packed/handed to
// the courier; moving to "in_transit" is what captures the tracking number.
export const ORDER_STATUS = {
  PLACED: 'placed',
  ACCEPTED: 'accepted',
  SHIPPED: 'shipped',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

export const ORDER_STATUS_FLOW = [
  ORDER_STATUS.PLACED,
  ORDER_STATUS.ACCEPTED,
  ORDER_STATUS.SHIPPED,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
];

export const ORDER_STATUS_LABELS = {
  placed: 'Placed',
  accepted: 'Accepted',
  shipped: 'Shipped',
  in_transit: 'In Transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function orderStatusLabel(status) {
  return ORDER_STATUS_LABELS[status] || status;
}

export const PAYMENT_METHOD = {
  COD: 'COD', // stored value kept as 'COD' for data continuity
};

// User-facing labels for stored payment-method values.
export const PAYMENT_LABELS = {
  COD: 'Cash payment',
};

export function paymentLabel(method) {
  return PAYMENT_LABELS[method] || method || 'Cash payment';
}

export const CURRENCY = 'INR';

// Customer support on WhatsApp (digits only, with country code) -- used by
// the floating support button on customer pages.
export const SUPPORT_WHATSAPP = '919110736115';
