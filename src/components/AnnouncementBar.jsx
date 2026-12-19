// Slim espresso announcement strip at the very top of customer pages.
// Desktop shows the full brand promise (plus the current store's free
// shipping threshold when it has one); phones get one short line so it never
// wraps into a block.
import { Box, Typography } from '@mui/material';
import { useStoreSelection } from '../store/useStoreSelection';
import { formatMoney } from '../lib/calculations';
import { isUsGroceryStore, storeCurrency } from '../lib/constants';
import { HERITAGE as H } from '../theme';

const Diamond = () => (
  <Box component="span" aria-hidden sx={{ color: H.brassOnDark, mx: 1.5, fontSize: '0.6rem', verticalAlign: 'middle' }}>◆</Box>
);

export default function AnnouncementBar() {
  const store = useStoreSelection((s) => s.selectedStore);
  const usZipCode = useStoreSelection((s) => s.usZipCode);
  const isUs = isUsGroceryStore(store);
  const currency = storeCurrency(store);
  const freeOver = Number(store?.freeShippingThreshold) > 0 ? Number(store.freeShippingThreshold) : 0;

  const desktop = isUs
    ? [
        usZipCode ? `Delivering to US ZIP ${usZipCode}` : 'Local US Grocery Delivery',
        freeOver ? `Free local delivery over ${formatMoney(freeOver, currency)}` : null,
        'Fresh groceries from trusted local US stores',
      ].filter(Boolean)
    : [
        freeOver ? `Free India shipping over ${formatMoney(freeOver, currency)}` : null,
        'Authentic products from trusted local makers',
        'Freshly packed to order',
        'India & international shipping (USA & worldwide)',
      ].filter(Boolean);

  const mobile = isUs
    ? (freeOver
        ? `Free delivery over ${formatMoney(freeOver, currency)}${usZipCode ? ` · ZIP ${usZipCode}` : ''}`
        : `Local US Grocery Delivery${usZipCode ? ` · ZIP ${usZipCode}` : ''}`)
    : (freeOver
        ? `Free India shipping over ${formatMoney(freeOver, currency)}`
        : 'Trusted makers · Carefully packed · Ships worldwide');

  return (
    <Box
      sx={{
        bgcolor: H.espresso, color: H.espressoText,
        borderBottom: '1px solid rgba(212, 163, 81, 0.25)',
        minHeight: { xs: 34, sm: 38 }, px: 2,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Typography
        variant="caption"
        sx={{ display: { xs: 'none', md: 'block' }, letterSpacing: '0.06em', fontWeight: 500, fontSize: '0.76rem', textAlign: 'center' }}
      >
        {desktop.map((t, i) => (
          <Box component="span" key={t}>{i > 0 && <Diamond />}{t}</Box>
        ))}
      </Typography>
      <Typography
        variant="caption" noWrap
        sx={{ display: { xs: 'block', md: 'none' }, letterSpacing: '0.04em', fontWeight: 500, fontSize: '0.74rem' }}
      >
        <Box component="span" aria-hidden sx={{ color: H.brassOnDark, mr: 1, fontSize: '0.55rem' }}>◆</Box>
        {mobile}
      </Typography>
    </Box>
  );
}
