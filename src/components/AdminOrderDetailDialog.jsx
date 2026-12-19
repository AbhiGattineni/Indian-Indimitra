import { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography, Box, Divider, Grid,
  IconButton, Chip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import EditIcon from '@mui/icons-material/Edit';
import { getUserProfile } from '../firebase/db';
import { formatMoney, cartWeightKg } from '../lib/calculations';
import { paymentLabel, ORDER_STATUS, storeCurrency } from '../lib/constants';
import { printInvoice } from '../lib/invoice';
import OrderStatusChip from './OrderStatusChip';
import OrderItemsDiff from './OrderItemsDiff';
import OrderItemsEditLog from './OrderItemsEditLog';
import OrderStatusActions from './OrderStatusActions';
import EditOrderDialog from './EditOrderDialog';
import TrackingStatus from './TrackingStatus';
import OrderFeedbackView from './OrderFeedbackView';
import { formatIST } from '../lib/datetime';

// addr.whatsappOption is only present on orders placed after the WhatsApp
// field shipped -- older orders fall back to showing the phone number,
// same as the app always assumed before this field existed.
function whatsappDisplay(addr) {
  if (addr.whatsappOption === 'different') {
    return addr.whatsappNumber ? `${addr.whatsappCountryCode || ''} ${addr.whatsappNumber}`.trim() : '';
  }
  if (addr.whatsappOption === 'none') return 'No WhatsApp';
  if (!addr.phone) return '';
  const phone = `${addr.phoneCountryCode || ''} ${addr.phone}`.trim();
  return `Same as phone (${phone})`;
}

function Field({ label, value }) {
  return (
    <Box sx={{ mb: 1 }}>
      <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
      <Typography variant="body2">{value || '—'}</Typography>
    </Box>
  );
}

export default function AdminOrderDetailDialog({ order, onClose, onChanged }) {
  const [customer, setCustomer] = useState(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setCustomer(null);
    if (order?.customerUid) {
      getUserProfile(order.customerUid).then(setCustomer).catch(() => {});
    }
  }, [order?.customerUid]);

  if (!order) return null;
  const addr = order.shippingAddress || {};
  // packedWeightKg/packagingFee only exist on orders placed after packaging
  // tracking shipped -- older orders fall back to the raw product weight
  // with no packaging breakdown, since we can't reconstruct it retroactively
  // (the store's packaging chart may have changed since).
  const packedKg = order.packedWeightKg ?? cartWeightKg(order.items);
  const packagingFee = order.packagingFee || 0;
  const baseShipping = +(Number(order.shippingFee || 0) - packagingFee).toFixed(2);
  const fmt = (n) => formatMoney(n, storeCurrency(order));

  return (
    <Dialog open={!!order} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        Order #{order.id.slice(0, 6)}
        <IconButton onClick={onClose} size="small"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2 }}>
          <OrderStatusChip status={order.status} />
          <Chip size="small" label={`Payment: ${paymentLabel(order.paymentMethod)}`} />
        </Box>

        <Typography variant="subtitle2" gutterBottom>Status</Typography>
        <OrderStatusActions order={order} onChanged={onChanged} />
        {![ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED].includes(order.status) && (
          <Button
            size="small"
            startIcon={<EditIcon />}
            sx={{ mt: 1 }}
            onClick={() => setEditing(true)}
          >
            Edit order items
          </Button>
        )}
        <OrderFeedbackView orderId={order.id} />

        {order.shipment?.trackingNumber && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom>Shipment</Typography>
            <TrackingStatus order={order} canRefresh onChanged={onChanged} />
          </>
        )}

        <Divider sx={{ my: 2 }} />

        <Grid container spacing={3}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" gutterBottom>Customer</Typography>
            <Field label="Name" value={customer?.displayName} />
            <Field label="Email" value={order.customerEmail} />
            <Field label="Phone" value={addr.phone ? `${addr.phoneCountryCode || ''} ${addr.phone}`.trim() : ''} />
            <Field label="WhatsApp" value={whatsappDisplay(addr)} />
            <Field label="Customer UID" value={order.customerUid} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" gutterBottom>Delivery address</Typography>
            <Field label="Apartment / building name" value={addr.notApartment ? 'Not an apartment' : addr.apartmentName} />
            {!addr.notApartment && <Field label="Apartment / unit number" value={addr.apartmentNumber} />}
            <Field label="Address" value={addr.line} />
            <Field label="City" value={addr.city} />
            <Field label={addr.country === 'IN' ? 'Pincode' : 'ZIP / Postal code'} value={addr.pincode} />
            <Field label="Country" value={addr.countryName || addr.country} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" gutterBottom>Store</Typography>
            <Field label="Store name" value={order.storeName} />
            <Field label="Store ID" value={order.storeId} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" gutterBottom>Timeline</Typography>
            <Field label="Placed" value={formatIST(order.createdAt)} />
            <Field label="Last updated" value={formatIST(order.updatedAt)} />
          </Grid>
        </Grid>

        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2" gutterBottom>Items</Typography>
        <OrderItemsDiff order={order} />
        <OrderItemsEditLog orderId={order.id} />

        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2" gutterBottom>Totals</Typography>
        <Field label="Total weight (shipment pricing)" value={`${packedKg.toFixed(2)} kg`} />
        <Field label="Seller subtotal (seller's own prices)" value={fmt(order.sellerSubtotal)} />
        <Field label="Margin (platform)" value={fmt(order.marginAmount)} />
        <Field label="Subtotal (customer-facing)" value={fmt(order.subtotal)} />
        <Field label="Shipping" value={fmt(baseShipping)} />
        {packagingFee > 0 && <Field label="Packaging cost" value={fmt(packagingFee)} />}
        <Field label="Tax" value={fmt(order.taxAmount)} />
        <Field label="Commission (platform, on seller subtotal)" value={fmt(order.commissionAmount)} />
        <Field label="Seller net" value={fmt(order.sellerNetAmount)} />
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" fontWeight={700}>Total: {fmt(order.total)}</Typography>

        {order.cancelReason && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom>Cancellation</Typography>
            <Field label="Reason" value={order.cancelReason} />
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button startIcon={<ReceiptLongIcon />} onClick={() => printInvoice(order, customer)}>
          View invoice
        </Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
      {editing && (
        <EditOrderDialog
          order={order}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged?.();
          }}
        />
      )}
    </Dialog>
  );
}
