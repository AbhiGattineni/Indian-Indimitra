// Lets a customer edit their own order's items while it's still `placed` —
// once a seller/FDM/admin accepts it, customer editing is locked (see
// MyOrders.jsx, which only renders the "Edit order" button for placed
// orders, and firestore.rules, which independently enforces the same
// cutoff). Admin/FDM reuse this same dialog (from AdminOrderDetailDialog and
// SellerOrders) to handle an unavailable item — for staff, editing stays
// open at any order status, not just "placed".
import { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Box, Typography, IconButton,
  ToggleButtonGroup, ToggleButton, TextField, Divider, MenuItem, Alert, CircularProgress,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import {
  getStore, getPlatformConfig, getShippingRates, listProductsByStore, updateOrderItems, logOrderItemsEdit,
} from '../firebase/db';
import {
  lineTotal, cartSubtotal, cartWeightKg, sellerSubtotal, shippingFee, taxAmount, commissionAmount,
  customerPrice, formatMoney,
} from '../lib/calculations';
import { isDomestic, internationalShipping, packedWeightKg } from '../lib/shipping';
import { useAuthStore } from '../store/useAuthStore';
import { ROLES, unitTypeShortLabel, isUsGroceryStore, storeCurrency } from '../lib/constants';
import InfoTip from './InfoTip';

const WEIGHT_OPTIONS = [
  { amount: 250, label: '250 g' },
  { amount: 500, label: '500 g' },
  { amount: 1000, label: '1 kg' },
];
const VOLUME_OPTIONS = [
  { amount: 250, label: '250 ml' },
  { amount: 500, label: '500 ml' },
  { amount: 1000, label: '1 L' },
];
const tierOptionsFor = (unitType) => (unitType === 'volume' ? VOLUME_OPTIONS : WEIGHT_OPTIONS);

export default function EditOrderDialog({ order, onClose, onSaved }) {
  const { user, profile } = useAuthStore();
  const isStaff = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [store, setStore] = useState(null);
  const [config, setConfig] = useState(null);
  const [shippingRates, setShippingRates] = useState(null);
  const [ready, setReady] = useState(false);
  const [addProductId, setAddProductId] = useState('');
  // Size (grams / millilitres; unused for piece products) and quantity for
  // the item being added.
  const [addAmount, setAddAmount] = useState(1000);
  const [addQty, setAddQty] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!order) return;
    setItems(order.items.map((it) => ({ ...it })));
    setReady(false);
    setError('');
    (async () => {
      const [s, cfg, rates, prods] = await Promise.all([
        getStore(order.storeId), getPlatformConfig(), getShippingRates(), listProductsByStore(order.storeId),
      ]);
      setStore(s);
      setConfig(cfg);
      setShippingRates(rates);
      setProducts(prods);
      setReady(true);
    })();
  }, [order?.id]);

  if (!order) return null;

  const updateQty = (lineId, delta) => {
    setItems((prev) => prev.map((it) => (
      it.lineId === lineId ? { ...it, qty: Math.max(1, it.qty + delta) } : it
    )));
  };
  // `amount` is grams for a weight line, millilitres for volume -- ignored
  // (and never called) for a piece line, which has no tier to change.
  const updateAmount = (lineId, unitType, amount) => {
    if (!amount) return;
    const field = unitType === 'volume' ? 'milliliters' : 'grams';
    setItems((prev) => prev.map((it) => (it.lineId === lineId ? { ...it, [field]: amount } : it)));
  };
  const removeLine = (lineId) => setItems((prev) => prev.filter((it) => it.lineId !== lineId));

  const addProduct = () => {
    const p = products.find((x) => x.id === addProductId);
    if (!p) return;
    const unitType = p.unitType || 'weight';
    const field = unitType === 'volume' ? 'milliliters' : 'grams';
    const amount = unitType === 'piece' ? null : addAmount;
    setItems((prev) => {
      // Same product at the same size already in the order -> just add to its qty.
      const existing = prev.find((it) => it.productId === p.id
        && (it.unitType || 'weight') === unitType && (unitType === 'piece' || it[field] === amount));
      if (existing) {
        return prev.map((it) => (it === existing ? { ...it, qty: it.qty + addQty } : it));
      }
      // A line whose size was changed keeps its original lineId (so the diff
      // shows it as changed), so that id may already be taken.
      let lineId = unitType === 'piece' ? `${p.id}_piece` : `${p.id}_${amount}`;
      if (prev.some((it) => it.lineId === lineId)) lineId = `${lineId}_${Date.now()}`;
      const line = {
        lineId, productId: p.id, name: p.name, price: customerPrice(p), sellerPrice: p.price,
        unitType, qty: addQty, imageUrl: p.imageUrl || '', instructions: '',
      };
      if (unitType !== 'piece') line[field] = amount;
      if (unitType !== 'weight') line.weightPerUnitKg = Number(p.weightPerUnitKg || 0);
      return [...prev, line];
    });
    setAddProductId('');
    setAddAmount(1000);
    setAddQty(1);
  };

  const isUsGrocery = isUsGroceryStore(store) || isUsGroceryStore(order);
  const currency = storeCurrency(store || order);
  const fmt = (n) => formatMoney(n, currency);
  const country = order.shippingAddress?.country || (isUsGrocery ? 'US' : 'IN');
  const withTotals = items.map((it) => ({ ...it, lineTotal: lineTotal(it) }));
  const subtotal = +cartSubtotal(withTotals).toFixed(2);
  const sellerSub = +sellerSubtotal(withTotals).toFixed(2);
  const margin = +(subtotal - sellerSub).toFixed(2);
  const totalKg = cartWeightKg(withTotals);
  const packedKg = packedWeightKg(totalKg, store?.packagingChart);
  const intl = !isUsGrocery && !isDomestic(country);
  const shipping = intl
    ? internationalShipping(country, packedKg, shippingRates)
    : +shippingFee(subtotal, store).toFixed(2);
  const baseShipping = intl ? internationalShipping(country, totalKg, shippingRates) : shipping;
  const packagingFee = intl ? Math.max(0, +(shipping - baseShipping).toFixed(2)) : 0;
  const tax = taxAmount(subtotal, config);
  const commission = commissionAmount(sellerSub, config);
  const total = +(subtotal + shipping + tax).toFixed(2);
  const sellerNet = +(sellerSub - commission).toFixed(2);

  const addableProducts = products.filter((p) => p.quantity !== 0);
  const addingProduct = products.find((x) => x.id === addProductId);
  const addingUnitType = addingProduct?.unitType || 'weight';

  const save = async () => {
    if (items.length === 0) {
      setError('An order needs at least one item — remove the whole order via Cancel instead.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await updateOrderItems(order.id, {
        items: withTotals,
        subtotal,
        sellerSubtotal: sellerSub,
        marginAmount: margin,
        shippingFee: shipping,
        packagingFee,
        productWeightKg: totalKg,
        packedWeightKg: packedKg,
        taxAmount: tax,
        commissionAmount: commission,
        sellerNetAmount: sellerNet,
        total,
      });
      await logOrderItemsEdit(order.id, {
        changedByUid: user.uid,
        changedByName: profile?.displayName || user.email || 'Unknown',
        changedByRole: profile?.role || 'unknown',
        itemsBefore: order.items,
        itemsAfter: withTotals,
      });
      onSaved?.();
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!order} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        Edit order #{order.id.slice(0, 6)}
        <IconButton onClick={onClose} size="small"><CloseIcon /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {!ready ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
        ) : (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
              {isStaff
                ? 'Editing as staff — changes are allowed at any order status. Let the customer know what changed.'
                : 'You can edit this order until the store accepts it.'}
              {' '}Changes will be shown as strike-through next to the new values on the order.
            </Typography>

            {items.map((it) => (
              <Box key={it.lineId} sx={{ mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Typography variant="body2" fontWeight={600} sx={{ flex: 1, minWidth: 0 }}>
                    {it.name}
                  </Typography>
                  <IconButton size="small" onClick={() => removeLine(it.lineId)} aria-label="Remove item">
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mt: 0.5 }}>
                  {it.unitType !== 'piece' && (
                    <ToggleButtonGroup
                      exclusive
                      size="small"
                      value={it.unitType === 'volume' ? it.milliliters : it.grams}
                      onChange={(_, a) => updateAmount(it.lineId, it.unitType, a)}
                    >
                      {tierOptionsFor(it.unitType).map((w) => (
                        <ToggleButton key={w.amount} value={w.amount} sx={{ px: 1.25, textTransform: 'none' }}>
                          {w.label}
                        </ToggleButton>
                      ))}
                    </ToggleButtonGroup>
                  )}
                  <Box sx={{ display: 'flex', alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                    <IconButton size="small" disabled={it.qty <= 1} onClick={() => updateQty(it.lineId, -1)}>
                      <RemoveIcon fontSize="small" />
                    </IconButton>
                    <Typography sx={{ minWidth: 24, textAlign: 'center' }}>{it.qty}</Typography>
                    <IconButton size="small" onClick={() => updateQty(it.lineId, 1)}>
                      <AddIcon fontSize="small" />
                    </IconButton>
                  </Box>
                  <Typography variant="body2" sx={{ ml: 'auto' }}>{fmt(lineTotal(it))}</Typography>
                </Box>
              </Box>
            ))}

            {items.length === 0 && (
              <Typography color="text.secondary" sx={{ mb: 2 }}>No items left in this order.</Typography>
            )}

            <Divider sx={{ my: 2 }} />

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <TextField
                select size="small" label="Add an item" value={addProductId}
                onChange={(e) => { setAddProductId(e.target.value); setAddAmount(1000); setAddQty(1); }}
                sx={{ flex: 1 }}
              >
                {addableProducts.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name} — {fmt(customerPrice(p))}/{unitTypeShortLabel(p.unitType)}
                  </MenuItem>
                ))}
              </TextField>
              <Button variant="outlined" disabled={!addProductId} onClick={addProduct}>Add</Button>
            </Box>
            {addingProduct && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mt: 1.5 }}>
                {addingUnitType !== 'piece' && (
                  <ToggleButtonGroup
                    exclusive size="small" value={addAmount}
                    onChange={(_, a) => { if (a) setAddAmount(a); }}
                  >
                    {tierOptionsFor(addingUnitType).map((w) => (
                      <ToggleButton key={w.amount} value={w.amount} sx={{ px: 1.25, textTransform: 'none' }}>
                        {w.label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                )}
                <Box sx={{ display: 'flex', alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                  <IconButton size="small" disabled={addQty <= 1} onClick={() => setAddQty((q) => Math.max(1, q - 1))}>
                    <RemoveIcon fontSize="small" />
                  </IconButton>
                  <Typography sx={{ minWidth: 24, textAlign: 'center' }}>{addQty}</Typography>
                  <IconButton size="small" onClick={() => setAddQty((q) => q + 1)}>
                    <AddIcon fontSize="small" />
                  </IconButton>
                </Box>
                <Typography variant="body2" sx={{ ml: 'auto' }}>
                  {fmt(lineTotal({
                    price: customerPrice(addingProduct), unitType: addingUnitType, qty: addQty,
                    ...(addingUnitType === 'volume' ? { milliliters: addAmount } : {}),
                    ...(addingUnitType === 'weight' ? { grams: addAmount } : {}),
                  }))}
                </Typography>
              </Box>
            )}

            <Divider sx={{ my: 2 }} />

            <Row label="Subtotal" value={fmt(subtotal)} />
            <Row
              label={isUsGrocery ? 'Local delivery' : (intl ? `Shipping — ${totalKg.toFixed(2)} kg` : 'Shipping')}
              value={intl ? fmt(baseShipping) : (shipping ? fmt(shipping) : 'Free')}
            />
            {intl && packagingFee > 0 && (
              <Row
                label={`Packaging (+${(packedKg - totalKg).toFixed(2)} kg)`}
                value={fmt(packagingFee)}
                info={`The box and packing material add real weight that ships with your order -- ${totalKg.toFixed(2)} kg of product becomes ${packedKg.toFixed(2)} kg once packed (+${(packedKg - totalKg).toFixed(2)} kg). Since shipping is priced by weight, that extra weight adds ${fmt(packagingFee)} to the shipping cost.`}
              />
            )}
            <Row
              label="Tax"
              value={fmt(tax)}
              info={`${((Number(config?.taxRate) || 0) * 100).toFixed(0)}% of the subtotal.`}
            />
            <Row label="Total" value={fmt(total)} bold />

            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!ready || saving} onClick={save}>
          Save changes
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function Row({ label, value, bold, info }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.4 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Typography fontWeight={bold ? 700 : 400}>{label}</Typography>
        {info && <InfoTip title={info} />}
      </Box>
      <Typography fontWeight={bold ? 700 : 400}>{value}</Typography>
    </Box>
  );
}
