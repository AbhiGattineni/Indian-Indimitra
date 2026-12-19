import {
  Box, Typography, IconButton, Button, Grid, Divider,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import StorefrontIcon from '@mui/icons-material/Storefront';
import { storePath } from '../../lib/storeLinks';
import { useNavigate } from 'react-router-dom';
import { useCartStore } from '../../store/useCartStore';
import { useStoreSelection } from '../../store/useStoreSelection';
import {
  formatMoney, cartSubtotal, lineTotal, formatSaleAmount, itemUnitAmount,
} from '../../lib/calculations';
import { storeCurrency } from '../../lib/constants';
import { placeholderImage } from '../../lib/placeholder';
import { HERITAGE as H } from '../../theme';

const num = { fontVariantNumeric: 'tabular-nums' };

export default function Cart() {
  const { items, storeId, storeName, currency: cartCurrency, setQty, removeItem } = useCartStore();
  const navigate = useNavigate();
  const { selectedStore, stores } = useStoreSelection();
  const cartStore = stores.find((s) => s.id === storeId) || (selectedStore?.id === storeId ? selectedStore : null);
  const currency = cartStore ? storeCurrency(cartStore) : (cartCurrency || 'INR');
  const count = items.reduce((n, i) => n + i.qty, 0);

  if (items.length === 0) {
    return (
      <Box sx={{ textAlign: 'center', py: { xs: 7, sm: 10 }, px: 2, border: `1px dashed ${H.inputBorder}`, borderRadius: 3, bgcolor: H.cream, maxWidth: 640, mx: 'auto' }}>
        <Box sx={{ width: 64, height: 64, borderRadius: '50%', bgcolor: H.sand, mx: 'auto', mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${H.hairline}` }}>
          <ShoppingBagOutlinedIcon sx={{ fontSize: 30, color: H.terracotta.main }} />
        </Box>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.6rem', sm: '2rem' }, mb: 1 }}>Your cart is empty</Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>Browse the store and add something you love.</Typography>
        <Button variant="contained" size="large" onClick={() => navigate(storePath(selectedStore))}>
          Explore products
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: { xs: 2.5, sm: 3.5 } }}>
        <Typography variant="overline">Your selection</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.7rem', sm: '2.2rem' } }}>Shopping cart</Typography>
        {storeName && (
          <Typography color="text.secondary" sx={{ mt: 0.5, display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <StorefrontIcon sx={{ fontSize: 18, color: H.terracotta.main }} /> From {storeName}
          </Typography>
        )}
      </Box>

      <Grid container spacing={{ xs: 2.5, md: 4 }} alignItems="flex-start">
        <Grid item xs={12} md={8}>
          <Box sx={{ border: `1px solid ${H.hairline}`, borderRadius: 2.5, bgcolor: H.cream, overflow: 'hidden' }}>
            {items.map((it, idx) => (
              <Box key={it.lineId}>
                {idx > 0 && <Divider />}
                <Box sx={{ display: 'flex', gap: { xs: 1.5, sm: 2 }, p: { xs: 1.75, sm: 2.25 } }}>
                  <Box
                    component="img" src={it.imageUrl || placeholderImage(it.name)} alt={it.name}
                    sx={{ width: { xs: 72, sm: 92 }, height: { xs: 72, sm: 92 }, objectFit: 'cover', borderRadius: 1.5, bgcolor: H.sand, border: `1px solid ${H.hairline}`, flexShrink: 0 }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 600, fontSize: { xs: '1rem', sm: '1.1rem' }, lineHeight: 1.3 }}>
                        {it.name}
                      </Typography>
                      <IconButton size="small" aria-label={`Remove ${it.name}`} onClick={() => removeItem(it.lineId)} sx={{ color: H.umber, mt: -0.5, mr: -0.5 }}>
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                      <Box component="span" sx={{ px: 1, py: 0.2, borderRadius: 1, bgcolor: H.sand, border: `1px solid ${H.hairline}`, fontSize: '0.76rem', fontWeight: 600, ...num }}>
                        {formatSaleAmount(it)}
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={num}>
                        {formatMoney(it.price * itemUnitAmount(it), currency)} each
                      </Typography>
                    </Box>
                    {it.instructions && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}>
                        Note: {it.instructions}
                      </Typography>
                    )}
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mt: 1.25 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', border: `1px solid ${H.inputBorder}`, borderRadius: 1.5, height: 34, bgcolor: H.ivory }}>
                        <IconButton size="small" aria-label="Decrease quantity" disabled={it.qty <= 1} onClick={() => setQty(it.lineId, Math.max(1, it.qty - 1))}>
                          <RemoveIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                        <Typography sx={{ minWidth: 28, textAlign: 'center', fontWeight: 700, fontSize: '0.9rem', ...num }}>{it.qty}</Typography>
                        <IconButton size="small" aria-label="Increase quantity" onClick={() => setQty(it.lineId, it.qty + 1)}>
                          <AddIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Box>
                      <Typography sx={{ fontWeight: 700, fontSize: '1.02rem', ...num }}>{formatMoney(lineTotal(it), currency)}</Typography>
                    </Box>
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Grid>

        <Grid item xs={12} md={4}>
          <Box sx={{ position: { md: 'sticky' }, top: 92, border: `1px solid ${H.hairline}`, borderRadius: 2.5, bgcolor: H.cream, p: { xs: 2.25, sm: 3 } }}>
            <Typography variant="h6" component="h2" sx={{ mb: 2 }}>Order summary</Typography>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
              <Typography color="text.secondary" sx={num}>Items ({count})</Typography>
              <Typography sx={{ fontWeight: 600, ...num }}>{formatMoney(cartSubtotal(items), currency)}</Typography>
            </Box>
            {storeName && (
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1, gap: 2 }}>
                <Typography color="text.secondary">Store</Typography>
                <Typography sx={{ fontWeight: 600, textAlign: 'right' }}>{storeName}</Typography>
              </Box>
            )}
            <Divider sx={{ my: 1.75, borderStyle: 'dashed', borderColor: H.inputBorder }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography sx={{ fontWeight: 700 }}>Subtotal</Typography>
              <Typography sx={{ fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 700, fontSize: '1.45rem', ...num }}>
                {formatMoney(cartSubtotal(items), currency)}
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              Shipping &amp; taxes calculated at checkout.
            </Typography>
            <Button fullWidth variant="contained" size="large" sx={{ mt: 2.5 }} onClick={() => navigate('/checkout')}>
              Proceed to checkout
            </Button>
            <Button fullWidth variant="outlined" color="primary" sx={{ mt: 1.25 }} onClick={() => navigate(storePath(selectedStore))}>
              Continue shopping
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
