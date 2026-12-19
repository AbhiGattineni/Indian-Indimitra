// Opens a clean, print-formatted invoice for an order in a new tab as a
// preview — a "Download" button in that tab triggers the browser's print
// dialog ("Save as PDF") on demand, rather than firing it immediately. Built
// as a standalone HTML document (own styles, no app CSS/dependencies) rather
// than printing the live page, so the layout stays predictable regardless of
// what else is on screen.
import { formatMoney, formatSaleAmount, cartWeightKg } from './calculations';
import { paymentLabel, storeCurrency } from './constants';
import { formatIST as formatTimestamp } from './datetime';

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function buildInvoiceHtml(order, customer, { includeSellerFinancials = true } = {}) {
  const addr = order.shippingAddress || {};
  const items = order.items || [];
  const fmt = (n) => formatMoney(n, storeCurrency(order));
  const rows = items.map((it) => `
    <tr>
      <td>${esc(it.name)}${it.instructions ? `<div class="note">Note: ${esc(it.instructions)}</div>` : ''}</td>
      <td>${esc(formatSaleAmount(it))}</td>
      <td class="num">${esc(it.qty)}</td>
      <td class="num">${esc(fmt(it.price))}</td>
      <td class="num">${esc(fmt(it.lineTotal))}</td>
    </tr>`).join('');

  // packedWeightKg/packagingFee only exist on orders placed after packaging
  // tracking shipped -- older orders fall back to raw product weight with
  // no packaging breakdown (can't be reconstructed after the fact).
  const packedKg = order.packedWeightKg ?? cartWeightKg(items);
  const packagingFee = order.packagingFee || 0;
  const baseShipping = +(Number(order.shippingFee || 0) - packagingFee).toFixed(2);

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Invoice - Order #${esc(order.id.slice(0, 6))}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #222; margin: 40px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #666; margin: 0 0 24px; }
  .grid { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
  .box h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #888; margin: 0 0 6px; }
  .box p { margin: 0 0 2px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #eee; font-size: 14px; }
  th { color: #888; text-transform: uppercase; font-size: 11px; letter-spacing: .04em; }
  td.num, th.num { text-align: right; }
  .note { color: #888; font-size: 12px; margin-top: 2px; }
  .totals { width: 280px; margin-left: auto; }
  .totals tr td { border: none; padding: 4px 6px; }
  .totals tr.grand td { border-top: 2px solid #222; font-weight: 700; font-size: 16px; }
  .footer { margin-top: 32px; color: #999; font-size: 12px; }
  .toolbar {
    display: flex; justify-content: flex-end; margin-bottom: 20px;
  }
  .toolbar button {
    font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
    background: #222; color: #fff; border: none; border-radius: 6px;
    padding: 10px 18px;
  }
  .toolbar button:hover { background: #444; }
  @media print {
    body { margin: 15mm; }
    .toolbar { display: none; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <button type="button" onclick="window.print()">Download</button>
  </div>
  <h1>INVOICE</h1>
  <p class="sub">Order #${esc(order.id.slice(0, 6))} &middot; Placed ${esc(formatTimestamp(order.createdAt))} &middot; Status: ${esc(order.status)}</p>

  <div class="grid">
    <div class="box">
      <h2>Seller / Store</h2>
      <p><strong>${esc(order.storeName)}</strong></p>
      <p>Store ID: ${esc(order.storeId)}</p>
    </div>
    <div class="box">
      <h2>Customer</h2>
      <p><strong>${esc(customer?.displayName || order.customerEmail)}</strong></p>
      <p>${esc(order.customerEmail)}</p>
      <p>${esc(addr.phone)}</p>
    </div>
    <div class="box">
      <h2>Ship to</h2>
      ${!addr.notApartment && (addr.apartmentName || addr.apartmentNumber)
        ? `<p>${esc([addr.apartmentName, addr.apartmentNumber ? `#${addr.apartmentNumber}` : ''].filter(Boolean).join(' '))}</p>`
        : ''}
      <p>${esc(addr.line)}</p>
      <p>${esc(addr.city)}</p>
      <p>${esc(addr.pincode)}, ${esc(addr.countryName || addr.country)}</p>
    </div>
  </div>

  <table>
    <thead>
      <tr><th>Item</th><th>Amount</th><th class="num">Qty</th><th class="num">Price/unit</th><th class="num">Line total</th></tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <table class="totals">
    <tr><td>Total weight</td><td class="num">${esc(packedKg.toFixed(2))} kg</td></tr>
    <tr><td>Subtotal</td><td class="num">${esc(fmt(order.subtotal))}</td></tr>
    <tr><td>Shipping</td><td class="num">${esc(fmt(baseShipping))}</td></tr>
    ${packagingFee > 0 ? `<tr><td>Packaging cost</td><td class="num">${esc(fmt(packagingFee))}</td></tr>` : ''}
    <tr><td>Tax</td><td class="num">${esc(fmt(order.taxAmount))}</td></tr>
    ${includeSellerFinancials ? `
    <tr><td>Margin (platform)</td><td class="num">${esc(fmt(order.marginAmount))}</td></tr>
    <tr><td>Commission (platform)</td><td class="num">${esc(fmt(order.commissionAmount))}</td></tr>
    <tr><td>Seller net</td><td class="num">${esc(fmt(order.sellerNetAmount))}</td></tr>` : ''}
    <tr class="grand"><td>Total</td><td class="num">${esc(fmt(order.total))}</td></tr>
  </table>

  <p>Payment method: ${esc(paymentLabel(order.paymentMethod))}</p>

  <div class="footer">Generated ${esc(formatTimestamp(new Date()))}</div>
</body>
</html>`;
}

function openInvoiceWindow(html) {
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.addEventListener('load', () => win.focus());
    win.addEventListener('unload', () => URL.revokeObjectURL(url));
  }
}

// Admin/seller-facing invoice — includes platform margin, commission, and
// seller-net figures.
export function printInvoice(order, customer) {
  openInvoiceWindow(buildInvoiceHtml(order, customer));
}

// Customer-facing invoice — omits platform margin/commission/seller-net,
// which are internal figures the customer shouldn't see.
export function printCustomerInvoice(order, customer) {
  openInvoiceWindow(buildInvoiceHtml(order, customer, { includeSellerFinancials: false }));
}
