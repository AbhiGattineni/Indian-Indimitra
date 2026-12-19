// Quick-view "mini ordering page": a compact single-column card — image
// banner up top, everything else (info, controls, Add to Cart) in one dense
// content block below, so there's no wasted whitespace from redundant
// padded sections or a mismatched image/content split.
import { useEffect, useState } from 'react';
import {
  Dialog, IconButton, Box, Typography, Button, Chip, Divider, Snackbar,
  ToggleButton, ToggleButtonGroup, TextField, Paper, Badge, Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import ShoppingCartCheckoutIcon from '@mui/icons-material/ShoppingCartCheckout';
import { useCartStore } from '../store/useCartStore';
import {
  formatMoney, formatSaleAmount, lineTotal as computeLineTotal, customerPrice,
} from '../lib/calculations';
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

export default function ProductModal({ open, product, storeId, storeName, currency = 'INR', onClose }) {
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const cartItems = useCartStore((s) => s.items);
  const [qty, setQty] = useState(1);
  const [amount, setAmount] = useState(1000);
  const [instructions, setInstructions] = useState('');
  const [toast, setToast] = useState(false);

  useEffect(() => {
    if (open) { setQty(1); setAmount(1000); setInstructions(''); }
  }, [open, product?.id]);

  if (!product) return null;

  const unitType = product.unitType || 'weight';
  const isPiece = unitType === 'piece';
  const tierOptions = unitType === 'volume' ? VOLUME_OPTIONS : WEIGHT_OPTIONS;
  const outOfStock = !product.quantity;
  const displayPrice = customerPrice(product);
  const productImages = getProductImages(product).length ? getProductImages(product) : [placeholderImage(product.name)];
  const unitPrice = isPiece ? displayPrice : displayPrice * (amount / 1000); // price for the selected tier
  const lineTotal = unitPrice * qty;

  // Existing cart lines for this product (one per tier selected so far, or
  // the single line for a piece product) — shown so re-opening the modal
  // doesn't hide what's already been added.
  const existingLines = cartItems
    .filter((i) => i.productId === product.id)
    .sort((a, b) => (a.grams || a.milliliters || 0) - (b.grams || b.milliliters || 0));

  const handleAdd = () => {
    addItem(storeId, storeName, product, isPiece ? 1 : amount, qty, instructions.trim(), currency);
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
          {storeName && <Typography variant="overline" sx={{ lineHeight: 1 }}>{storeName}</Typography>}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
            <Typography variant="h5" component="h2" sx={{ fontSize: { xs: '1.4rem', sm: '1.65rem' } }}>
              {product.name}
            </Typography>
            <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
              <Typography sx={{ color: H.terracotta.main, fontWeight: 700, fontSize: { xs: '1.25rem', sm: '1.4rem' }, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
                {formatMoney(displayPrice, currency)}
              </Typography>
              <Typography variant="caption" color="text.secondary">per {product.unit}</Typography>
            </Box>
          </Box>

          {outOfStock ? (
            <Chip label="Sold out" size="small" sx={{ alignSelf: 'flex-start' }} />
          ) : (
            <Chip
              size="small" color="success"
              label={<Box component="span" sx={{ fontVariantNumeric: 'tabular-nums' }}>In stock · {product.quantity} {product.unit}</Box>}
              sx={{ alignSelf: 'flex-start' }}
            />
          )}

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

          <Button
            variant="contained"
            size="large"
            startIcon={<ShoppingCartIcon />}
            disabled={outOfStock}
            onClick={handleAdd}
            fullWidth
            sx={{ py: 1.3, fontSize: '1rem' }}
          >
            {outOfStock ? 'Currently unavailable' : `Add to Cart · ${formatMoney(lineTotal, currency)}`}
          </Button>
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
