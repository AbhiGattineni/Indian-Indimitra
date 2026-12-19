// Modal to pick how & which business to shop — all in one single inline view
// (no screen-swapping or back-button round-trips):
//   - Top: Two selectable boxes ("US Grocery Delivery" & "Indian Products Delivery")
//   - Below (inline):
//       * "US Grocery Delivery" -> 5-digit US ZIP/PIN input + available stores
//         (sorted nearest-first) or unserved-ZIP wishlist box right underneath.
//       * "Indian Products Delivery" -> approved Indian stores list right underneath.
import { useEffect, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, Box, Typography, IconButton, Stack, Chip,
  TextField, Button, Alert, InputAdornment, Divider,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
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

  // null = neither option expanded yet (first-time landing); 'us' | 'indian' = expanded inline below
  const [selectedType, setSelectedType] = useState(null);
  const [zipInput, setZipInput] = useState('');
  const [checkedZip, setCheckedZip] = useState('');
  const [zipError, setZipError] = useState('');
  const [wishlistInput, setWishlistInput] = useState('');
  const [wishlistSavedFor, setWishlistSavedFor] = useState('');
  const wasOpenRef = useRef(false);

  // Initialize ONLY when the modal transitions from closed -> open, so updating
  // `usZipCode` while checking a ZIP inside the modal NEVER resets the view!
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      let initial = null;
      if (switcherInitialView === 'us' || switcherInitialView === 'indian') {
        initial = switcherInitialView;
      } else if (selectedStore) {
        initial = isUsGroceryStore(selectedStore) ? 'us' : 'indian';
      }
      setSelectedType(initial);
      setZipInput(usZipCode || '');
      setCheckedZip(usZipCode || '');
      setZipError('');
      setWishlistInput('');
      setWishlistSavedFor('');
    }
    wasOpenRef.current = open;
  }, [open, switcherInitialView, selectedStore, usZipCode]);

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
      setZipError('Enter a valid 5-digit US ZIP code (for example, 94086).');
      return;
    }

    setZipError('');
    setWishlistSavedFor('');
    setCheckedZip(normalized);
    setUsZipCode(normalized);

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

    // If visitor came from a direct link to a specific US store and their ZIP
    // is eligible for that store, take them straight into it.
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
      scroll="paper"
      PaperProps={{ sx: { borderRadius: 3 } }}
    >
      <DialogTitle sx={{ pb: 1, pt: 2.75, pr: 6 }}>
        <Typography variant="overline" component="div" sx={{ lineHeight: 1.4 }}>
          Welcome to Indimitra
        </Typography>
        {pendingUsStore ? `Verify ZIP for ${pendingUsStore.name}` : 'How would you like to order?'}

        {!mandatory && (
          <IconButton onClick={onClose} aria-label="Close" sx={{ position: 'absolute', right: 10, top: 10 }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        )}

        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontFamily: 'inherit' }}>
          {pendingUsStore
            ? `Enter your 5-digit US ZIP / PIN code below to confirm ${pendingUsStore.name} delivers to your address.`
            : 'Select a delivery option below to view available stores.'}
        </Typography>
      </DialogTitle>

      <DialogContent sx={{ pt: '12px !important', pb: 3 }}>
        {/* ---------------- ALWAYS-VISIBLE TOP TWO OPTION BOXES ---------------- */}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          {[
            {
              key: 'us',
              icon: LocalGroceryStoreOutlinedIcon,
              title: 'US Grocery Delivery',
              badge: '$ USD · By ZIP',
              desc: 'Daily groceries from local stores in the US, delivered to your ZIP code.',
            },
            {
              key: 'indian',
              icon: PublicOutlinedIcon,
              title: 'Indian Products Delivery',
              badge: `₹ INR · ${indianStores.length} ${indianStores.length === 1 ? 'Store' : 'Stores'}`,
              desc: 'Authentic food, sweets, pickles, crafts & gifts shipped from India.',
            },
          ].map((opt) => {
            const Icon = opt.icon;
            const isSelected = selectedType === opt.key;
            return (
              <Box
                key={opt.key}
                role="button"
                aria-pressed={isSelected}
                tabIndex={0}
                onClick={() => {
                  setSelectedType(opt.key);
                  setZipError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedType(opt.key);
                    setZipError('');
                  }
                }}
                sx={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  p: 2,
                  borderRadius: 2.5,
                  border: isSelected ? '2px solid' : '1px solid',
                  borderColor: isSelected ? 'primary.main' : 'divider',
                  bgcolor: isSelected ? (t) => t.palette.custom.primarySoft : 'background.paper',
                  cursor: 'pointer',
                  transition: 'border-color .18s, background-color .18s, box-shadow .18s',
                  '&:hover': {
                    borderColor: isSelected ? 'primary.main' : 'secondary.main',
                    boxShadow: '0 6px 18px rgba(35, 25, 21, 0.07)',
                  },
                  '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.1 }}>
                  <Box
                    sx={{
                      width: 40, height: 40, borderRadius: 2,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      bgcolor: isSelected ? 'primary.main' : 'background.subtle',
                      color: isSelected ? 'primary.contrastText' : 'primary.main',
                      border: '1px solid',
                      borderColor: isSelected ? 'primary.main' : 'divider',
                    }}
                  >
                    <Icon fontSize="small" />
                  </Box>
                  {isSelected ? (
                    <Chip
                      size="small"
                      color="primary"
                      icon={<CheckCircleIcon sx={{ fontSize: '15px !important' }} />}
                      label="Selected"
                      sx={{ fontWeight: 700, fontSize: '0.7rem' }}
                    />
                  ) : (
                    <Chip
                      size="small"
                      label={opt.badge}
                      variant="outlined"
                      sx={{ fontWeight: 600, fontSize: '0.68rem' }}
                    />
                  )}
                </Box>

                <Typography sx={{ fontSize: '1.05rem', fontWeight: 700, mb: 0.4 }}>
                  {opt.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.82rem', lineHeight: 1.45 }}>
                  {opt.desc}
                </Typography>
              </Box>
            );
          })}
        </Stack>

        {/* ---------------- INLINE OPTIONS SECTION RIGHT BELOW ---------------- */}
        {selectedType === 'us' && (
          <Box sx={{ mt: 2.5 }}>
            <Divider sx={{ mb: 2.25 }} />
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
                  label="Enter your 5-digit US ZIP / PIN Code"
                  placeholder="e.g. 94086"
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
                    ? ' Pick from available stores delivering to your ZIP below, or try another ZIP code.'
                    : " We've saved your ZIP code so we can expand here soon."}
                </Alert>
              )}

              {checkedZip && matchingUsStores.length > 0 && (
                <>
                  {!pendingMismatch && (
                    <Alert severity="success" sx={{ py: 0.5 }}>
                      Delivering to <strong>{checkedZip}</strong> — {matchingUsStores.length}{' '}
                      {matchingUsStores.length === 1 ? 'store' : 'stores'} available. Select a store below:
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
                    p: 2,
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
                      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                        We&apos;ve saved your ZIP code (<strong>{checkedZip}</strong>) so we can bring local grocery delivery to your area soon.
                      </Typography>
                    </>
                  )}

                  <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75, color: 'text.primary' }}>
                    What groceries or items were you looking for in {checkedZip}? (optional)
                  </Typography>
                  <Box component="form" onSubmit={handleSaveWishlist} sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      size="small"
                      fullWidth
                      placeholder="e.g. Fresh vegetables, dosa batter, milk, snacks..."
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
            </Stack>
          </Box>
        )}

        {selectedType === 'indian' && (
          <Box sx={{ mt: 2.5 }}>
            <Divider sx={{ mb: 2 }} />
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.25, fontWeight: 700 }}>
              Available Indian Stores
            </Typography>
            {indianStores.length === 0 ? (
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
            )}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}
