// Quick-view "mini ordering page": a compact single-column card — image
// banner up top, everything else (info, controls, Add to Cart) in one dense
// content block below, so there's no wasted whitespace from redundant
// padded sections or a mismatched image/content split.
import { useEffect, useState } from 'react';
import {
  Dialog, IconButton, Box, Typography, Button, Chip, Divider, Snackbar,
  ToggleButton, ToggleButtonGroup, TextField, Paper, Badge, Alert, Stack,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import ShoppingCartCheckoutIcon from '@mui/icons-material/ShoppingCartCheckout';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import { useCartStore } from '../store/useCartStore';
import { useStoreSelection } from '../store/useStoreSelection';
import {
  formatMoney, formatSaleAmount, lineTotal as computeLineTotal, customerPrice, productDiscount,
} from '../lib/calculations';
import { isUsGroceryStore } from '../lib/constants';
import { storeServesZip } from '../lib/usGrocery';
import { piecesForGrams } from '../lib/pieceWeights';
import { placeholderImage } from '../lib/placeholder';
import ProductReviews from './ProductReviews';
import ProductImageGallery from './ProductImageGallery';
import { HERITAGE as H } from '../theme';

const label = {
  display: 'block', mb: 0.75, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em',
  textTransform: 'uppercase', color: H.brass.dark,
};
import { productImages as getProductImages } from '../lib/productImages';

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

export default function ProductModal({
  open,
  product,
  store = null,
  storeId,
  storeName,
  currency = 'INR',
  onClose,
  onVisitStore,
}) {
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const cartItems = useCartStore((s) => s.items);
  const cartStoreId = useCartStore((s) => s.storeId);
  const cartStoreName = useCartStore((s) => s.storeName);
  const { selectedStore, setStore, usZipCode, openSwitcher } = useStoreSelection();
  const [qty, setQty] = useState(1);
  const [amount, setAmount] = useState(1000);
  const [instructions, setInstructions] = useState('');
  const [toast, setToast] = useState(false);

  useEffect(() => {
    if (open) { setQty(1); setAmount(1000); setInstructions(''); }
  }, [open, product?.id]);

  if (!product) return null;

  const resolvedStoreId = storeId || store?.id || product.storeId;
  const resolvedStoreName = storeName || store?.name || '';
  const unitType = product.unitType || 'weight';
  const isPiece = unitType === 'piece';
  const tierOptions = unitType === 'volume' ? VOLUME_OPTIONS : WEIGHT_OPTIONS;
  const outOfStock = !product.quantity;
  const displayPrice = customerPrice(product);
  const discount = productDiscount(product);
  const productImages = getProductImages(product).length ? getProductImages(product) : [placeholderImage(product.name)];
  const unitPrice = isPiece ? displayPrice : displayPrice * (amount / 1000); // price for the selected tier
  const lineTotal = unitPrice * qty;

  // US Grocery stores require a verified 5-digit serviceable US ZIP before ordering.
  const needsUsZipVerification = Boolean(
    store && isUsGroceryStore(store) && !storeServesZip(store, usZipCode)
  );
  // Cart is one-store-at-a-time; warn clearly if adding from a different store.
  const isDifferentCartStore = Boolean(
    cartStoreId && resolvedStoreId && cartStoreId !== resolvedStoreId && cartItems.length > 0
  );

  // Existing cart lines for this product (one per tier selected so far, or
  // the single line for a piece product) — shown so re-opening the modal
  // doesn't hide what's already been added.
  const existingLines = cartItems
    .filter((i) => i.productId === product.id && (!cartStoreId || cartStoreId === resolvedStoreId))
    .sort((a, b) => (a.grams || a.milliliters || 0) - (b.grams || b.milliliters || 0));

  const handleAdd = () => {
    if (needsUsZipVerification) {
      onClose();
      openSwitcher(false, { view: 'us', pendingStore: store });
      return;
    }
    if (store && selectedStore?.id !== store.id) {
      // Sync selectedStore (also clears any prior store's cart before adding).
      setStore(store);
    }
    addItem(resolvedStoreId, resolvedStoreName, product, isPiece ? 1 : amount, qty, instructions.trim(), currency);
    setToast(true);
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        maxWidth="sm"
        fullWidth
        scroll="body"
        PaperProps={{ sx: { overflow: 'hidden', my: { xs: 2, sm: 4 }, mx: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: undefined } } }}
      >
        <Box sx={{ position: 'relative', bgcolor: H.sand, borderBottom: `1px solid ${H.hairline}` }}>
          <ProductImageGallery images={productImages} alt={product.name} height={{ xs: 260, sm: 360 }} />
          {discount && (
            <Chip
              icon={<LocalOfferIcon sx={{ fontSize: '0.9rem !important', color: `${H.cream} !important` }} />}
              label={`${discount.percent}% OFF`}
              size="small"
              sx={{
                position: 'absolute', top: 12, left: 12,
                bgcolor: H.terracotta.main, color: H.cream, fontWeight: 700,
                boxShadow: '0 2px 8px rgba(30,21,17,0.28)',
              }}
            />
          )}
          <IconButton
            onClick={onClose}
            sx={{
              position: 'absolute', top: 8, right: 8,
              bgcolor: 'rgba(255, 253, 249, 0.92)', border: `1px solid ${H.hairline}`, '&:hover': { bgcolor: H.cream },
            }}
            aria-label="Close"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <Box sx={{ p: { xs: 2.25, sm: 3 }, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {resolvedStoreName && (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}>
                <StorefrontIcon sx={{ fontSize: 15, color: H.brass.dark }} />
                <Typography variant="overline" sx={{ lineHeight: 1 }}>{resolvedStoreName}</Typography>
              </Box>
              {onVisitStore && (
                <Button
                  size="small"
                  onClick={() => { onClose(); onVisitStore(store || { id: resolvedStoreId, name: resolvedStoreName }); }}
                  endIcon={<ArrowForwardIcon sx={{ fontSize: '0.95rem !important' }} />}
                  sx={{ py: 0.25, px: 1, fontSize: '0.78rem', fontWeight: 700, color: H.terracotta.main }}
                >
                  Visit store
                </Button>
              )}
            </Box>
          )}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
            <Typography variant="h5" component="h2" sx={{ fontSize: { xs: '1.4rem', sm: '1.65rem' } }}>
              {product.name}
            </Typography>
            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
              <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: 0.75 }}>
                {discount && (
                  <Typography
                    sx={{
                      color: 'text.secondary', textDecoration: 'line-through',
                      fontSize: '0.92rem', fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {formatMoney(discount.compareAtPrice, currency)}
                  </Typography>
                )}
                <Typography sx={{ color: H.terracotta.main, fontWeight: 700, fontSize: { xs: '1.25rem', sm: '1.4rem' }, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(displayPrice, currency)}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">per {product.unit}</Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
            {outOfStock ? (
              <Chip label="Sold out" size="small" />
            ) : (
              <Chip
                size="small" color="success"
                label={<Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>In stock · {product.quantity} {product.unit}</Box>}
              />
            )}
            {discount && (
              <Chip
                size="small"
                variant="outlined"
                label={`Save ${formatMoney(discount.savings, currency)} (${discount.percent}% off)`}
                sx={{ borderColor: H.terracotta.light, color: H.terracotta.main, fontWeight: 600 }}
              />
            )}
          </Box>

          {product.warning && (
            <Alert severity="error" icon={<WarningAmberIcon fontSize="small" />} sx={{ py: 0.25 }}>
              {product.warning}
            </Alert>
          )}

          {product.description && (
            <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.65 }}>
              {product.description}
            </Typography>
          )}

          <ProductReviews productId={product.id} />

          {existingLines.length > 0 && (
            <Paper variant="outlined" sx={{ p: 1.5, bgcolor: H.sand, borderColor: H.hairline }}>
              <Typography variant="caption" fontWeight={700} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                <ShoppingCartCheckoutIcon sx={{ fontSize: 15 }} color="primary" />
                Already in your cart
              </Typography>
              {existingLines.map((line) => (
                <Box key={line.lineId} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="body2">
                    {formatSaleAmount(line)} × {line.qty}
                    {line.instructions && (
                      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                        ({line.instructions})
                      </Typography>
                    )}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}>
                    <Typography variant="body2" fontWeight={600}>{formatMoney(computeLineTotal(line), currency)}</Typography>
                    <IconButton size="small" onClick={() => removeItem(line.lineId)} aria-label="Remove from cart">
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Box>
                </Box>
              ))}
            </Paper>
          )}

          <Divider />

          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            {!isPiece && (
              <Box sx={{ flex: '1 1 auto' }}>
                <Typography sx={label}>
                  {unitType === 'volume' ? 'Choose volume' : 'Choose weight'}
                </Typography>
                <ToggleButtonGroup
                  exclusive
                  size="small"
                  value={amount}
                  onChange={(_, v) => v && setAmount(v)}
                  disabled={outOfStock}
                >
                  {tierOptions.map((w) => {
                    const pieces = unitType === 'weight' ? piecesForGrams(product.name, w.amount) : null;
                    const tierKey = unitType === 'volume' ? 'milliliters' : 'grams';
                    const inCartQty = existingLines.find((l) => l[tierKey] === w.amount)?.qty || 0;
                    return (
                      <ToggleButton key={w.amount} value={w.amount} sx={{ px: 1.5, py: 0.75, fontWeight: 600, textTransform: 'none', fontVariantNumeric: 'tabular-nums' }}>
                        <Badge
                          badgeContent={inCartQty}
                          color="primary"
                          sx={{ '& .MuiBadge-badge': { top: -8, right: -8 } }}
                        >
                          {w.label}{pieces ? ` (~${pieces})` : ''}
                        </Badge>
                      </ToggleButton>
                    );
                  })}
                </ToggleButtonGroup>
              </Box>
            )}

            <Box>
              <Typography sx={label}>Quantity</Typography>
              <Box
                sx={{
                  display: 'flex', alignItems: 'center', border: `1px solid ${H.inputBorder}`, bgcolor: H.cream,
                  borderRadius: 1.5, opacity: outOfStock ? 0.4 : 1, width: 'fit-content', height: 40,
                }}
              >
                <IconButton size="small" disabled={outOfStock || qty <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}>
                  <RemoveIcon fontSize="small" />
                </IconButton>
                <Typography sx={{ minWidth: 32, textAlign: 'center', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {qty}
                </Typography>
                <IconButton size="small" disabled={outOfStock}
                  onClick={() => setQty((q) => q + 1)}>
                  <AddIcon fontSize="small" />
                </IconButton>
              </Box>
            </Box>
          </Box>

          <TextField
            label="Special instructions (optional)"
            placeholder="e.g. less sweet, extra crispy…"
            multiline
            minRows={1}
            size="small"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            disabled={outOfStock}
            fullWidth
          />

          <Divider sx={{ borderStyle: 'dashed', borderColor: H.inputBorder }} />

          <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Box>
              <Typography variant="subtitle2" fontWeight={700} component="span">
                Total
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {isPiece ? 'Each' : tierOptions.find((w) => w.amount === amount)?.label} × {qty} @ {formatMoney(unitPrice, currency)}
                </Box>
              </Typography>
            </Box>
            <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: '1.4rem', fontVariantNumeric: 'tabular-nums' }}>
              {formatMoney(lineTotal, currency)}
            </Typography>
          </Box>

          {needsUsZipVerification && (
            <Alert severity="info" icon={<LocationOnOutlinedIcon fontSize="small" />} sx={{ py: 0.5 }}>
              This is a local US Grocery store. Verify your 5-digit US ZIP code first to confirm delivery availability.
            </Alert>
          )}

          {!needsUsZipVerification && isDifferentCartStore && (
            <Alert severity="warning" sx={{ py: 0.5 }}>
              Your cart has {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'} from{' '}
              <strong>{cartStoreName || 'another store'}</strong>. Adding this item starts a fresh cart for{' '}
              <strong>{resolvedStoreName || 'this store'}</strong>.
            </Alert>
          )}

          <Stack direction={{ xs: 'column', sm: onVisitStore ? 'row' : 'column' }} spacing={1.25}>
            <Button
              variant="contained"
              size="large"
              startIcon={needsUsZipVerification ? <LocationOnOutlinedIcon /> : <ShoppingCartIcon />}
              disabled={outOfStock}
              onClick={handleAdd}
              fullWidth
              sx={{ py: 1.3, fontSize: '0.98rem' }}
            >
              {outOfStock
                ? 'Currently unavailable'
                : needsUsZipVerification
                  ? 'Verify US ZIP to order'
                  : isDifferentCartStore
                    ? `Replace cart & Add · ${formatMoney(lineTotal, currency)}`
                    : `Add to Cart · ${formatMoney(lineTotal, currency)}`}
            </Button>
            {onVisitStore && (
              <Button
                variant="outlined"
                size="large"
                startIcon={<StorefrontIcon />}
                endIcon={<ArrowForwardIcon />}
                onClick={() => { onClose(); onVisitStore(store || { id: resolvedStoreId, name: resolvedStoreName }); }}
                sx={{
                  py: 1.3,
                  px: 2.25,
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  borderColor: H.inputBorder,
                  color: H.ink,
                  '&:hover': { borderColor: H.terracotta.main, color: H.terracotta.main, bgcolor: H.sand },
                }}
              >
                Visit {resolvedStoreName ? (resolvedStoreName.length > 18 ? 'store' : resolvedStoreName) : 'store'}
              </Button>
            )}
          </Stack>
        </Box>
      </Dialog>

      <Snackbar
        open={toast}
        autoHideDuration={2000}
        onClose={() => setToast(false)}
        message="Added to cart"
      />
    </>
  );
}
