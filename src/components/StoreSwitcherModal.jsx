// Modal to pick how & which business to shop:
//   1. Two-box gateway ("US Grocery Delivery" vs "Indian Products Delivery")
//   2. "Indian Products Delivery" -> lists approved Indian stores -> common flow
//   3. "US Grocery Delivery" -> asks for 5-digit US ZIP/PIN code first, logs
//      every entered ZIP to Firestore, checks delivery eligibility, sorts
//      matching US stores nearest-first (with admin priority), and captures
//      optional item requests when a ZIP isn't served yet.
import { useEffect, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, Box, Typography, IconButton, Stack, Chip,
  TextField, Button, Alert, InputAdornment,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import StorefrontIcon from '@mui/icons-material/Storefront';
import LocalGroceryStoreOutlinedIcon from '@mui/icons-material/LocalGroceryStoreOutlined';
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import { useNavigate } from 'react-router-dom';
import { useStoreSelection } from '../store/useStoreSelection';
import { useAuthStore } from '../store/useAuthStore';
import {
  ROLES, STORE_TYPES, isUsGroceryStore, storeCurrency,
} from '../lib/constants';
import { storePath } from '../lib/storeLinks';
import {
  normalizeUsZip, getMatchingUsStoresForZip, storeServesZip,
} from '../lib/usGrocery';
import { formatMoney } from '../lib/calculations';
import { logDemandEvent } from '../firebase/db';

function StoreRow({ store, active, onSelect, showDeliveryHint = false }) {
  const currency = storeCurrency(store);
  const flatFee = Number(store.shippingFlatFee || 0);
  const freeOver = Number(store.freeShippingThreshold || 0);
  let deliveryHint = '';
  if (showDeliveryHint) {
    if (freeOver > 0 && flatFee > 0) {
      deliveryHint = `${formatMoney(flatFee, currency)} delivery · Free over ${formatMoney(freeOver, currency)}`;
    } else if (freeOver > 0 && flatFee === 0) {
      deliveryHint = `Free local delivery`;
    } else if (flatFee > 0) {
      deliveryHint = `${formatMoney(flatFee, currency)} local delivery`;
    } else {
      deliveryHint = 'Free local delivery';
    }
  }

  return (
    <Box
      role="button"
      onClick={() => onSelect(store)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(store);
        }
      }}
      sx={{
        display: 'flex', alignItems: 'center', gap: 1.5, p: 1.75,
        border: '1px solid',
        borderColor: active ? 'primary.main' : 'divider',
        bgcolor: active ? (t) => t.palette.custom.primarySoft : 'background.paper',
        borderRadius: 2, cursor: 'pointer',
        transition: 'border-color .2s, background-color .2s, box-shadow .2s',
        '&:hover': {
          borderColor: 'secondary.main',
          boxShadow: (t) => (t.palette.custom.primaryGlowHover !== 'none'
            ? '0 6px 18px rgba(35, 25, 21, 0.06)'
            : 'none'),
        },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
      }}
    >
      <Box
        sx={{
          width: 42, height: 42, borderRadius: '50%', flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: active ? 'primary.main' : 'background.subtle',
          color: active ? 'primary.contrastText' : 'primary.main',
          border: '1px solid', borderColor: active ? 'primary.main' : 'divider',
        }}
      >
        {isUsGroceryStore(store)
          ? <LocalGroceryStoreOutlinedIcon fontSize="small" />
          : <StorefrontIcon fontSize="small" />}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
          <Typography noWrap sx={{ fontWeight: 600, fontSize: '1.02rem' }}>
            {store.name}
          </Typography>
          {store.internal && (
            <Chip label="Testing" size="small" color="warning" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
          )}
        </Box>
        {store.pickupAddress && (
          <Typography variant="body2" color="text.secondary" noWrap>
            {store.pickupAddress}
          </Typography>
        )}
        {deliveryHint && (
          <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 600, display: 'block', mt: 0.2 }}>
            {deliveryHint}
          </Typography>
        )}
      </Box>
      {active
        ? <CheckCircleIcon color="primary" fontSize="small" />
        : <Chip label="Visit" size="small" variant="outlined" color="primary" sx={{ fontWeight: 700 }} />}
    </Box>
  );
}

// `mandatory`: when true, the customer has no valid store selected yet and must
// pick one to proceed -- no close button, and backdrop/Escape can't dismiss it.
export default function StoreSwitcherModal({ open, onClose, mandatory = false }) {
  const {
    stores, selectedStore, setStore, usZipCode, setUsZipCode,
    switcherInitialView, pendingUsStore,
  } = useStoreSelection();
  const { user, profile } = useAuthStore();
  const navigate = useNavigate();

  const [view, setView] = useState('home'); // 'home' | 'us' | 'indian'
  const [zipInput, setZipInput] = useState('');
  const [checkedZip, setCheckedZip] = useState('');
  const [zipError, setZipError] = useState('');
  const [wishlistInput, setWishlistInput] = useState('');
  const [wishlistSavedFor, setWishlistSavedFor] = useState('');

  useEffect(() => {
    if (!open) return;
    setView(switcherInitialView || 'home');
    setZipInput(usZipCode || '');
    setCheckedZip(usZipCode || '');
    setZipError('');
    setWishlistInput('');
    setWishlistSavedFor('');
  }, [open, switcherInitialView, usZipCode]);

  const isStaff = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;
  const visibleStores = isStaff ? stores : stores.filter((s) => !s.internal);
  const indianStores = visibleStores.filter((s) => !isUsGroceryStore(s));
  const usStores = visibleStores.filter((s) => isUsGroceryStore(s));
  const matchingUsStores = checkedZip ? getMatchingUsStoresForZip(usStores, checkedZip) : [];

  const choose = (store) => {
    setStore(store);
    onClose();
    navigate(storePath(store));
  };

  const handleClose = (_event, reason) => {
    if (mandatory && (reason === 'backdropClick' || reason === 'escapeKeyDown')) return;
    onClose();
  };

  const handleCheckZip = (e) => {
    e?.preventDefault();
    const raw = zipInput.trim();
    if (!raw) {
      setZipError('Please enter your 5-digit US ZIP / PIN code.');
      return;
    }
    const normalized = normalizeUsZip(raw);
    if (!normalized) {
      // Save whatever raw code was typed so expansion tracking never drops entries.
      logDemandEvent({
        type: 'zip_check',
        zipCode: raw.slice(0, 16),
        storeId: pendingUsStore?.id || '',
        storeName: pendingUsStore?.name || '',
        storeType: STORE_TYPES.US_GROCERY,
        deliverable: false,
        matchedCount: 0,
        customerUid: user?.uid || '',
        customerEmail: user?.email || '',
      });
      setCheckedZip('');
      setZipError('Enter a valid 5-digit US ZIP code (for example, 75035).');
      return;
    }

    setZipError('');
    setWishlistSavedFor('');
    setUsZipCode(normalized);
    setCheckedZip(normalized);

    const matched = getMatchingUsStoresForZip(usStores, normalized);
    const pendingMatches = pendingUsStore ? storeServesZip(pendingUsStore, normalized) : false;

    logDemandEvent({
      type: 'zip_check',
      zipCode: normalized,
      storeId: pendingUsStore?.id || '',
      storeName: pendingUsStore?.name || '',
      storeType: STORE_TYPES.US_GROCERY,
      deliverable: pendingUsStore ? pendingMatches : matched.length > 0,
      matchedCount: matched.length,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });

    // Direct store link flow: if the verified ZIP is served by that exact US store,
    // enter the store right away.
    if (pendingUsStore && pendingMatches) {
      setStore(pendingUsStore);
      onClose();
      navigate(storePath(pendingUsStore), { replace: true });
    }
  };

  const handleSaveWishlist = (e) => {
    e?.preventDefault();
    const q = wishlistInput.trim();
    if (!q || !checkedZip) return;
    logDemandEvent({
      type: 'wishlist_request',
      zipCode: checkedZip,
      query: q,
      storeType: STORE_TYPES.US_GROCERY,
      deliverable: false,
      matchedCount: 0,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });
    setWishlistSavedFor(q);
    setWishlistInput('');
  };

  const pendingMismatch = Boolean(
    pendingUsStore && checkedZip && !storeServesZip(pendingUsStore, checkedZip)
  );

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      disableEscapeKeyDown={mandatory}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 0.75, pt: 3, pr: 6 }}>
        {view !== 'home' && (
          <Button
            size="small"
            startIcon={<ArrowBackIcon fontSize="small" />}
            onClick={() => { setView('home'); setZipError(''); }}
            sx={{ mb: 1, ml: -1, px: 1, fontWeight: 600, color: 'text.secondary' }}
          >
            All delivery options
          </Button>
        )}

        <Typography variant="overline" component="div" sx={{ lineHeight: 1.4 }}>
          {view === 'home' && 'Welcome to Indimitra'}
          {view === 'us' && 'Local US Stores · USD ($)'}
          {view === 'indian' && 'Direct from India · INR (₹)'}
        </Typography>

        {view === 'home' && 'How would you like to order?'}
        {view === 'us' && (pendingUsStore ? `Verify ZIP for ${pendingUsStore.name}` : 'US Grocery Delivery')}
        {view === 'indian' && 'Indian Products Delivery'}

        {!mandatory && (
          <IconButton onClick={onClose} aria-label="Close" sx={{ position: 'absolute', right: 10, top: 10 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}

        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontFamily: 'inherit' }}>
          {view === 'home' && 'Choose a delivery service below to explore available stores.'}
          {view === 'us' && (
            pendingUsStore
              ? `Enter your 5-digit US ZIP / PIN code so we can confirm ${pendingUsStore.name} delivers to your address.`
              : 'Enter your 5-digit US ZIP / PIN code to check delivery availability and see stores near you.'
          )}
          {view === 'indian' && 'Pick an Indian store to browse authentic products delivered across India & worldwide.'}
        </Typography>
      </DialogTitle>

      <DialogContent sx={{ pt: '16px !important', pb: 3 }}>
        {/* ---------------- STEP 1: TWO CHOICE BOXES ---------------- */}
        {view === 'home' && (
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            {[
              {
                key: 'us',
                icon: LocalGroceryStoreOutlinedIcon,
                title: 'US Grocery Delivery',
                badge: 'ZIP Code Check · $ USD',
                desc: 'Order daily groceries online from local stores in the US — delivered right to your ZIP code.',
                cta: usZipCode ? `Check stores (${usZipCode})` : 'Enter ZIP code',
                active: Boolean(selectedStore && isUsGroceryStore(selectedStore)),
              },
              {
                key: 'indian',
                icon: PublicOutlinedIcon,
                title: 'Indian Products Delivery',
                badge: `${indianStores.length} ${indianStores.length === 1 ? 'Store' : 'Stores'} · ₹ INR`,
                desc: 'Authentic Indian sweets, snacks, pickles, handicrafts & gifts shipped across India & abroad.',
                cta: 'View stores',
                active: Boolean(selectedStore && !isUsGroceryStore(selectedStore)),
              },
            ].map((opt) => {
              const Icon = opt.icon;
              return (
                <Box
                  key={opt.key}
                  role="button"
                  tabIndex={0}
                  onClick={() => setView(opt.key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setView(opt.key);
                    }
                  }}
                  sx={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    p: 2.25,
                    borderRadius: 2.5,
                    border: '1.5px solid',
                    borderColor: opt.active ? 'primary.main' : 'divider',
                    bgcolor: opt.active ? (t) => t.palette.custom.primarySoft : 'background.paper',
                    cursor: 'pointer',
                    transition: 'border-color .2s, transform .2s, box-shadow .2s',
                    '&:hover': {
                      borderColor: 'secondary.main',
                      transform: 'translateY(-2px)',
                      boxShadow: '0 10px 24px rgba(35, 25, 21, 0.08)',
                    },
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
                    <Box
                      sx={{
                        width: 46, height: 46, borderRadius: 2,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        bgcolor: 'primary.main', color: 'primary.contrastText',
                      }}
                    >
                      <Icon />
                    </Box>
                    <Chip
                      size="small"
                      label={opt.badge}
                      variant="outlined"
                      color={opt.active ? 'primary' : 'default'}
                      sx={{ fontWeight: 600, fontSize: '0.7rem' }}
                    />
                  </Box>

                  <Typography variant="h6" sx={{ fontSize: '1.15rem', fontWeight: 700, mb: 0.75 }}>
                    {opt.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2, flexGrow: 1, lineHeight: 1.5 }}>
                    {opt.desc}
                  </Typography>

                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'primary.main', fontWeight: 700, fontSize: '0.9rem' }}>
                    <span>{opt.cta}</span>
                    <ArrowForwardIcon sx={{ fontSize: 17 }} />
                  </Box>
                </Box>
              );
            })}
          </Stack>
        )}

        {/* ---------------- STEP 2A: US GROCERY DELIVERY (ZIP FLOW) ---------------- */}
        {view === 'us' && (
          <Stack spacing={2}>
            <Box
              component="form"
              onSubmit={handleCheckZip}
              sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}
            >
              <TextField
                size="small"
                fullWidth
                autoFocus
                label="US ZIP / PIN Code"
                placeholder="e.g. 75035"
                value={zipInput}
                onChange={(e) => {
                  setZipInput(e.target.value);
                  if (zipError) setZipError('');
                }}
                error={!!zipError}
                helperText={zipError || ''}
                inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LocationOnOutlinedIcon fontSize="small" color="primary" />
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                type="submit"
                variant="contained"
                sx={{ height: 40, px: 2.5, flexShrink: 0, whiteSpace: 'nowrap' }}
              >
                Check ZIP
              </Button>
            </Box>

            {pendingMismatch && (
              <Alert severity="warning">
                <strong>{pendingUsStore.name}</strong> does not deliver to ZIP <strong>{checkedZip}</strong>.
                {matchingUsStores.length > 0
                  ? ' You can pick from other stores delivering to your ZIP below, or try a different ZIP code.'
                  : " We've saved your ZIP code so we can expand here soon."}
              </Alert>
            )}

            {checkedZip && matchingUsStores.length > 0 && (
              <>
                {!pendingMismatch && (
                  <Alert severity="success" sx={{ py: 0.5 }}>
                    Delivering to <strong>{checkedZip}</strong> — {matchingUsStores.length}{' '}
                    {matchingUsStores.length === 1 ? 'store' : 'stores'} available near you.
                  </Alert>
                )}
                <Stack spacing={1.25}>
                  {matchingUsStores.map((s) => (
                    <StoreRow
                      key={s.id}
                      store={s}
                      active={s.id === selectedStore?.id}
                      onSelect={choose}
                      showDeliveryHint
                    />
                  ))}
                </Stack>
              </>
            )}

            {checkedZip && matchingUsStores.length === 0 && (
              <Box
                sx={{
                  p: 2.25,
                  borderRadius: 2,
                  border: '1px dashed',
                  borderColor: 'divider',
                  bgcolor: 'background.subtle',
                }}
              >
                {!pendingMismatch && (
                  <>
                    <Typography sx={{ fontWeight: 700, mb: 0.5 }}>
                      We don&apos;t deliver to ZIP {checkedZip} yet
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.75 }}>
                      We&apos;ve saved your ZIP code (<strong>{checkedZip}</strong>) to help us bring local grocery delivery to your neighborhood soon.
                    </Typography>
                  </>
                )}

                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75, color: 'text.primary' }}>
                  What groceries or items would you like us to carry in {checkedZip}? (optional)
                </Typography>
                <Box component="form" onSubmit={handleSaveWishlist} sx={{ display: 'flex', gap: 1 }}>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="e.g. Fresh vegetables, idli batter, milk, snacks..."
                    value={wishlistInput}
                    onChange={(e) => setWishlistInput(e.target.value)}
                    sx={{ bgcolor: 'background.paper' }}
                  />
                  <Button
                    type="submit"
                    variant="outlined"
                    disabled={!wishlistInput.trim()}
                    sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  >
                    Save
                  </Button>
                </Box>
                {wishlistSavedFor && (
                  <Alert severity="success" sx={{ mt: 1.25, py: 0.25 }}>
                    Saved &ldquo;{wishlistSavedFor}&rdquo; for ZIP <strong>{checkedZip}</strong>. Thank you!
                  </Alert>
                )}
              </Box>
            )}

            {!checkedZip && !zipError && (
              <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', py: 1 }}>
                Please verify your ZIP code before browsing so we only show stores that deliver to your door.
              </Typography>
            )}
          </Stack>
        )}

        {/* ---------------- STEP 2B: INDIAN PRODUCTS DELIVERY ---------------- */}
        {view === 'indian' && (
          indianStores.length === 0 ? (
            <Typography color="text.secondary">No Indian stores available yet.</Typography>
          ) : (
            <Stack spacing={1.25}>
              {indianStores.map((s) => (
                <StoreRow
                  key={s.id}
                  store={s}
                  active={s.id === selectedStore?.id}
                  onSelect={choose}
                />
              ))}
            </Stack>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
