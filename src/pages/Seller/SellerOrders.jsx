import { useEffect, useState } from 'react';
import {
  Box, Typography, Accordion, AccordionSummary, AccordionDetails, Divider, CircularProgress, Chip, Button,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EditIcon from '@mui/icons-material/Edit';
import { useAuthStore } from '../../store/useAuthStore';
import { getStoreByOwner, listOrdersByStore } from '../../firebase/db';
import { formatMoney } from '../../lib/calculations';
import { formatIST } from '../../lib/datetime';
import { ROLES, ORDER_STATUS, storeCurrency } from '../../lib/constants';
import { orderWasEdited } from '../../lib/orderDiff';
import { formatAddressLine } from '../../lib/address';
import OrderStatusChip from '../../components/OrderStatusChip';
import OrderItemsDiff from '../../components/OrderItemsDiff';
import OrderItemsEditLog from '../../components/OrderItemsEditLog';
import OrderStatusActions from '../../components/OrderStatusActions';
import EditOrderDialog from '../../components/EditOrderDialog';
import TrackingStatus from '../../components/TrackingStatus';
import OrderFeedbackView from '../../components/OrderFeedbackView';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';

// storeOverride lets an FDM (or admin) run a specific assigned store; sellers
// leave it undefined and their own owned store is looked up.
export default function SellerOrders({ storeOverride }) {
  const { user, profile } = useAuthStore();
  const [store, setStore] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingOrder, setEditingOrder] = useState(null);

  // Only Admin/FDM change order status — after confirming with the customer.
  // A seller viewing their own store's orders gets a read-only list.
  const canManageStatus = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;

  const load = async (s) => {
    const st = s || storeOverride || (await getStoreByOwner(user.uid));
    setStore(st);
    setOrders(await listOrdersByStore(st.id));
    setLoading(false);
  };
  useEffect(() => { if (user) load(storeOverride); }, [user, storeOverride?.id]);

  const pager = usePagination(orders, { initialPageSize: 15, resetDeps: [storeOverride?.id] });

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  return (
    <Box>
      <Typography variant="h5" gutterBottom>Store orders</Typography>
      {orders.length === 0 && <Typography color="text.secondary">No orders yet.</Typography>}
      {pager.pagedItems.map((o) => (
        <Accordion key={o.id}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', width: '100%', flexWrap: 'wrap', rowGap: 0.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{formatIST(o.createdAt)}</Typography>
              <Typography sx={{ flexGrow: 1 }}>#{o.id.slice(0, 6)}</Typography>
              <Typography>{formatMoney(o.total, storeCurrency(o.currency ? o : store))}</Typography>
              {orderWasEdited(o.originalItems, o.items) && (
                <Chip size="small" label="Edited" color="warning" variant="outlined" />
              )}
              <OrderStatusChip status={o.status} />
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <OrderItemsDiff order={o} />
            <OrderItemsEditLog orderId={o.id} />
            {canManageStatus && ![ORDER_STATUS.DELIVERED, ORDER_STATUS.CANCELLED].includes(o.status) && (
              <Button size="small" startIcon={<EditIcon />} sx={{ mt: 1 }} onClick={() => setEditingOrder(o)}>
                Edit order items
              </Button>
            )}
            <Divider sx={{ my: 1 }} />
            <Typography variant="body2">
              Ship to: {formatAddressLine(o.shippingAddress)} · ☎ {o.shippingAddress?.phone}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Your net: {formatMoney(o.sellerNetAmount, storeCurrency(o.currency ? o : store))} (commission {formatMoney(o.commissionAmount, storeCurrency(o.currency ? o : store))})
            </Typography>

            <TrackingStatus order={o} canRefresh={canManageStatus} onChanged={() => load(store)} />

            {canManageStatus && (
              <Box sx={{ mt: 2 }}>
                <OrderFeedbackView orderId={o.id} />
                <OrderStatusActions order={o} onChanged={() => load(store)} />
              </Box>
            )}
          </AccordionDetails>
        </Accordion>
      ))}
      <ListPagination
        page={pager.page}
        pageCount={pager.pageCount}
        total={pager.total}
        startIndex={pager.startIndex}
        endIndex={pager.endIndex}
        onPageChange={pager.setPage}
        label="orders"
      />
      {editingOrder && (
        <EditOrderDialog
          order={editingOrder}
          onClose={() => setEditingOrder(null)}
          onSaved={() => {
            setEditingOrder(null);
            load(store);
          }}
        />
      )}
    </Box>
  );
}
