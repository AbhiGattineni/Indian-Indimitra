import { useEffect, useState } from 'react';
import {
  Box, Typography, Accordion, AccordionSummary, AccordionDetails, Chip, Divider,
  CircularProgress, Button,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import {
  listOrdersByCustomer, updateOrderStatus, listReviewsByCustomer, listOrderFeedbackByCustomer,
} from '../../firebase/db';
import { useAuthStore } from '../../store/useAuthStore';
import { formatMoney, cartWeightKg } from '../../lib/calculations';
import { formatIST } from '../../lib/datetime';
import { ORDER_STATUS, paymentLabel, isUsGroceryStore, storeCurrency } from '../../lib/constants';
import { orderWasEdited } from '../../lib/orderDiff';
import { formatAddressLine } from '../../lib/address';
import { printCustomerInvoice } from '../../lib/invoice';
import OrderStatusChip from '../../components/OrderStatusChip';
import OrderItemsDiff from '../../components/OrderItemsDiff';
import OrderItemsEditLog from '../../components/OrderItemsEditLog';
import EditOrderDialog from '../../components/EditOrderDialog';
import TrackingStatus from '../../components/TrackingStatus';
import ReviewOrderDialog from '../../components/ReviewOrderDialog';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';
import { HERITAGE as H } from '../../theme';

export default function MyOrders() {
  const { user, profile } = useAuthStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [reviewingOrder, setReviewingOrder] = useState(null);
  const [reviewedProductIds, setReviewedProductIds] = useState(new Set());
  const [reviewedOrderIds, setReviewedOrderIds] = useState(new Set());
  const pager = usePagination(orders, { initialPageSize: 10 });

  const load = async () => {
    setLoading(true);
    const [os, reviews, feedback] = await Promise.all([
      listOrdersByCustomer(user.uid),
      listReviewsByCustomer(user.uid),
      listOrderFeedbackByCustomer(user.uid),
    ]);
    setOrders(os);
    setReviewedProductIds(new Set(reviews.map((r) => r.productId)));
    setReviewedOrderIds(new Set(feedback.map((f) => f.orderId)));
    setLoading(false);
  };
  useEffect(() => { if (user) load(); }, [user]);

  const cancel = async (o) => {
    await updateOrderStatus(o.id, ORDER_STATUS.CANCELLED, {
      cancelReason: 'Cancelled by customer',
      cancelledBy: user.uid,
    });
    load();
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  return (
    <Box>
      <Box sx={{ mb: { xs: 2.5, sm: 3.5 } }}>
        <Typography variant="overline">Your account</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.7rem', sm: '2.2rem' } }}>My orders</Typography>
      </Box>
      {orders.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 7, px: 2, border: `1px dashed ${H.inputBorder}`, borderRadius: 2.5, bgcolor: H.cream }}>
          <Typography variant="h6" component="p" sx={{ mb: 0.5 }}>No orders yet</Typography>
          <Typography color="text.secondary">Your orders will show up here once you place one.</Typography>
        </Box>
      )}
      {pager.pagedItems.map((o) => {
        // packedWeightKg/packagingFee only exist on orders placed after
        // packaging tracking shipped -- older orders fall back to the raw
        // product weight with no packaging breakdown.
        const packedKg = o.packedWeightKg ?? cartWeightKg(o.items);
        const productKg = o.productWeightKg ?? cartWeightKg(o.items);
        const packagingFee = o.packagingFee || 0;
        const baseShipping = +(Number(o.shippingFee || 0) - packagingFee).toFixed(2);
        const cur = storeCurrency(o);
        const isUs = isUsGroceryStore(o);
        return (
        <Accordion
          key={o.id}
          sx={{ mb: 1.5, borderRadius: '10px !important', '&:before': { display: 'none' }, '&.Mui-expanded': { borderColor: H.brass.main } }}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: { xs: 1.75, sm: 2.5 }, py: 0.5 }}>
            <Box sx={{ display: 'flex', gap: { xs: 1, sm: 2 }, alignItems: 'center', width: '100%', flexWrap: 'wrap', rowGap: 0.75 }}>
              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Box component="span" sx={{ px: 1, py: 0.15, borderRadius: 1, bgcolor: H.sand, border: `1px solid ${H.hairline}`, fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>
                    #{o.id.slice(0, 6)}
                  </Box>
                  <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 600, fontSize: '1.05rem' }}>{o.storeName}</Typography>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, fontVariantNumeric: 'tabular-nums' }}>
                  {formatIST(o.createdAt)}{isUs ? '' : ` · ${packedKg.toFixed(2)} kg`}
                </Typography>
              </Box>
              <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatMoney(o.total, cur)}</Typography>
              {orderWasEdited(o.originalItems, o.items) && (
                <Chip size="small" label="Edited" color="warning" variant="outlined" />
              )}
              <OrderStatusChip status={o.status} />
            </Box>
          </AccordionSummary>
          <AccordionDetails sx={{ px: { xs: 1.75, sm: 2.5 }, pb: 2.5, borderTop: `1px solid ${H.softRule}`, pt: 2 }}>
            <OrderItemsDiff order={o} />
            <OrderItemsEditLog orderId={o.id} />
            <Divider sx={{ my: 1 }} />
            <Typography variant="body2">
              Deliver to: {formatAddressLine(o.shippingAddress)}
            </Typography>
            {!isUs && (
              <Typography variant="body2" color="text.secondary">
                Weight: {packedKg.toFixed(2)} kg ({productKg.toFixed(2)} kg product + packaging)
              </Typography>
            )}
            <Typography variant="body2" color="text.secondary">
              {isUs ? 'Delivery' : 'Shipping'}: {baseShipping ? formatMoney(baseShipping, cur) : 'Free'}
              {packagingFee > 0 ? ` + Packaging: ${formatMoney(packagingFee, cur)}` : ''}
            </Typography>
            <TrackingStatus order={o} canRefresh={false} />
            <Box sx={{ mt: 1 }}>
              <Chip size="small" label={`Payment: ${paymentLabel(o.paymentMethod)}`} />
            </Box>
            <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
              {o.status === ORDER_STATUS.PLACED && (
                <Button size="small" onClick={() => setEditing(o)}>
                  Edit order
                </Button>
              )}
              {[ORDER_STATUS.PLACED, ORDER_STATUS.ACCEPTED].includes(o.status) && (
                <Button color="error" size="small" onClick={() => cancel(o)}>
                  Cancel order
                </Button>
              )}
              {o.status === ORDER_STATUS.DELIVERED && (
                <Button size="small" variant="outlined" onClick={() => setReviewingOrder(o)}>
                  {reviewedOrderIds.has(o.id) || o.items?.some((it) => reviewedProductIds.has(it.productId))
                    ? 'Edit review'
                    : 'Review order'}
                </Button>
              )}
              <Button size="small" startIcon={<ReceiptLongIcon />} onClick={() => printCustomerInvoice(o, profile)}>
                View invoice
              </Button>
            </Box>
          </AccordionDetails>
        </Accordion>
        );
      })}
      <ListPagination
        page={pager.page}
        pageCount={pager.pageCount}
        total={pager.total}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        label="orders"
      />
      <EditOrderDialog order={editing} onClose={() => setEditing(null)} onSaved={load} />
      <ReviewOrderDialog
        order={reviewingOrder}
        onClose={() => setReviewingOrder(null)}
        onSaved={load}
      />
    </Box>
  );
}
