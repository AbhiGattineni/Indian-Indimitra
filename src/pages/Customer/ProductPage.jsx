import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import {
  Box, Grid, Typography, Button, Chip, Snackbar, Alert, Skeleton, Link as MuiLink, Divider,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { Link } from 'react-router-dom';
import { storePath } from '../../lib/storeLinks';
import { HERITAGE as H } from '../../theme';
import { db } from '../../firebase/config';
import { getStore } from '../../firebase/db';
import { useCartStore } from '../../store/useCartStore';
import { formatINR, customerPrice } from '../../lib/calculations';
import { placeholderImage } from '../../lib/placeholder';
import ProductImageGallery from '../../components/ProductImageGallery';
import { productImages } from '../../lib/productImages';
import AddToCartDialog from '../../components/AddToCartDialog';

export default function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const addItem = useCartStore((s) => s.addItem);
  const [product, setProduct] = useState(null);
  const [store, setStore] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const snap = await getDoc(doc(db, 'products', id));
      if (snap.exists()) {
        const p = { id: snap.id, ...snap.data() };
        setProduct(p);
        if (p.storeId) setStore(await getStore(p.storeId));
      }
      setLoading(false);
    })();
  }, [id]);

  if (loading) {
    return (
      <Grid container spacing={{ xs: 3, md: 6 }}>
        <Grid item xs={12} md={6}><Skeleton variant="rounded" sx={{ width: '100%', height: { xs: 300, md: 460 } }} /></Grid>
        <Grid item xs={12} md={6}>
          <Skeleton width="30%" /><Skeleton width="80%" height={48} /><Skeleton width="40%" height={36} /><Skeleton height={120} />
        </Grid>
      </Grid>
    );
  }
  if (!product) {
    return (
      <Box sx={{ textAlign: 'center', py: 8, border: `1px dashed ${H.inputBorder}`, borderRadius: 2.5, bgcolor: H.cream }}>
        <Typography variant="h5" component="h1" sx={{ mb: 1 }}>Product not found</Typography>
        <Typography color="text.secondary" sx={{ mb: 2.5 }}>It may have been removed or the link is incorrect.</Typography>
        <Button variant="contained" component={Link} to="/">Browse delicacies</Button>
      </Box>
    );
  }

  const handleConfirm = ({ grams, qty, instructions }) => {
    addItem(product.storeId, store?.name || '', product, grams, qty, instructions);
    setToast(true);
  };
  const soldOut = !product.quantity;

  return (
    <Box>
      <MuiLink
        component={Link} to={store ? storePath(store) : '/'} underline="none"
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, color: H.umber, fontWeight: 600, fontSize: '0.9rem', mb: { xs: 2, sm: 3 }, '&:hover': { color: H.terracotta.main } }}
      >
        <ArrowBackIcon sx={{ fontSize: 18 }} /> Back to {store?.name || 'store'}
      </MuiLink>

      <Grid container spacing={{ xs: 3, md: 6 }}>
        <Grid item xs={12} md={6}>
          <Box sx={{ border: `1px solid ${H.hairline}`, borderRadius: 2.5, overflow: 'hidden', bgcolor: H.sand }}>
            <ProductImageGallery
              images={productImages(product).length ? productImages(product) : [placeholderImage(product.name)]}
              alt={product.name}
              height={{ xs: 300, md: 460 }}
            />
          </Box>
        </Grid>
        <Grid item xs={12} md={6}>
          {store && (
            <Chip
              icon={<StorefrontIcon sx={{ fontSize: '16px !important' }} />}
              label={`Crafted by ${store.name}`} size="small" color="secondary" sx={{ mb: 1.5 }}
            />
          )}
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '1.9rem', md: '2.5rem' }, mb: 1.5 }}>
            {product.name}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mb: 2 }}>
            <Typography sx={{ color: H.terracotta.main, fontWeight: 700, fontSize: { xs: '1.6rem', md: '1.9rem' }, fontVariantNumeric: 'tabular-nums' }}>
              {formatINR(customerPrice(product))}
            </Typography>
            <Typography color="text.secondary">per {product.unit}</Typography>
          </Box>
          {soldOut
            ? <Chip label="Sold out" size="small" />
            : <Chip label={`In stock · ${product.quantity} ${product.unit}`} size="small" color="success" />}
          {product.warning && (
            <Alert severity="error" icon={<WarningAmberIcon fontSize="small" />} sx={{ mt: 2 }}>
              {product.warning}
            </Alert>
          )}
          {product.description && (
            <Typography color="text.secondary" sx={{ my: 2.5, lineHeight: 1.7 }}>{product.description}</Typography>
          )}
          <Divider sx={{ my: 2.5 }} />
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Button
              variant="contained" size="large" onClick={() => setDialogOpen(true)} disabled={soldOut}
              startIcon={<ShoppingBagOutlinedIcon />} sx={{ flex: { xs: '1 1 100%', sm: '0 0 auto' } }}
            >
              {soldOut ? 'Currently unavailable' : 'Add to cart'}
            </Button>
            <Button variant="outlined" color="primary" size="large" onClick={() => navigate('/cart')} sx={{ flex: { xs: '1 1 100%', sm: '0 0 auto' } }}>
              Go to cart
            </Button>
          </Box>
          <Box sx={{ mt: 3, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1 }}>
            {['Homemade, small batch', 'Packed to order', 'India & USA delivery'].map((t) => (
              <Box key={t} sx={{ textAlign: 'center', p: 1.25, border: `1px solid ${H.hairline}`, borderRadius: 1.5, bgcolor: H.cream, fontSize: '0.78rem', fontWeight: 600, color: H.umber }}>
                {t}
              </Box>
            ))}
          </Box>
        </Grid>
      </Grid>
      <AddToCartDialog
        open={dialogOpen}
        product={product}
        onClose={() => setDialogOpen(false)}
        onConfirm={handleConfirm}
      />
      <Snackbar
        open={toast}
        autoHideDuration={2000}
        onClose={() => setToast(false)}
        message="Added to cart"
      />
    </Box>
  );
}
