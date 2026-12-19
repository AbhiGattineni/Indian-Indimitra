import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box, Typography, Paper, TextField, Button, Divider, Stack, Alert, Chip, MenuItem, Link,
  Checkbox, FormControlLabel, RadioGroup, Radio, FormLabel, CircularProgress, InputAdornment,
} from '@mui/material';
import { useCartStore } from '../../store/useCartStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useStoreSelection } from '../../store/useStoreSelection';
import { resendVerificationEmail, refreshEmailVerified } from '../../firebase/auth';
import ShippingRateDialog from '../../components/ShippingRateDialog';
import AddressAutocomplete from '../../components/AddressAutocomplete';
import InfoTip from '../../components/InfoTip';
import { DEFAULT_USD_INR_RATE } from '../../lib/garudavegaRates';
import { placesEnabled } from '../../lib/googlePlaces';
import {
  getStore, getPlatformConfig, getShippingRates, createOrder, clearCart as clearCartDoc,
} from '../../firebase/db';
import {
  cartSubtotal, cartWeightKg, lineTotal, sellerSubtotal, shippingFee, taxAmount, commissionAmount, formatMoney,
} from '../../lib/calculations';
import {
  PAYMENT_METHOD, isUsGroceryStore, storeCurrency, storeTypeOf,
} from '../../lib/constants';
import { normalizeUsZip, storeServesZip } from '../../lib/usGrocery';
import { HERITAGE as H } from '../../theme';
import {
  SHIPPING_COUNTRIES, isDomestic, internationalShipping, countryName, packedWeightKg,
  SERVICE_TIERS,
} from '../../lib/shipping';

// Dial-code options for the Phone/WhatsApp fields specifically -- separate
// from SHIPPING_COUNTRIES (the delivery destination), and deliberately
// limited to USA and India for now.
const PHONE_COUNTRIES = [
  { code: 'US', dial: '+1', label: 'USA (+1)' },
  { code: 'IN', dial: '+91', label: 'India (+91)' },
];

export default function Checkout() {
  const navigate = useNavigate();
  const { items, storeId, storeName, currency: cartCurrency, clear } = useCartStore();
  const { user } = useAuthStore();
  const { usZipCode, setUsZipCode, openSwitcher } = useStoreSelection();
  // Orders need a verified email (enforced in firestore.rules). Google
  // sign-ins are already verified; email/password accounts verify via link.
  const [emailVerified, setEmailVerified] = useState(!!user?.emailVerified);
  const [verifyMsg, setVerifyMsg] = useState('');
  useEffect(() => { setEmailVerified(!!user?.emailVerified); }, [user?.uid, user?.emailVerified]);
  const resendVerify = async () => {
    try { await resendVerificationEmail(); setVerifyMsg(`Sent. Check ${user?.email} (and spam), click the link, then tap "I've verified".`); } catch (e) { setVerifyMsg(e.code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes.' : 'Could not send. Try again.'); }
  };
  const checkVerified = async () => {
    const ok = await refreshEmailVerified();
    setEmailVerified(ok);
    setVerifyMsg(ok ? '' : "Not verified yet. Click the link in the email first, then try again.");
  };
  const [store, setStore] = useState(null);
  const [storeLoading, setStoreLoading] = useState(Boolean(storeId));
  const [config, setConfig] = useState(null);
  const [shippingRates, setShippingRates] = useState(null);
  const [addr, setAddr] = useState({
    line: '', apartmentName: '', apartmentNumber: '', notApartment: false, city: '', pincode: '', phone: '',
  });
  const [country, setCountry] = useState('US');
  const [placing, setPlacing] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState('');
  const [rateChartOpen, setRateChartOpen] = useState(false);
  const [phoneCountry, setPhoneCountry] = useState('US');

  // WhatsApp: no default -- the customer must explicitly pick one of
  // 'same' as phone (no extra input needed), 'different' (a distinct
  // WhatsApp number, required once chosen), or 'none' (no WhatsApp at all,
  // also no extra input needed).
  const [whatsappOption, setWhatsappOption] = useState('');
  const [whatsappCountry, setWhatsappCountry] = useState('US');
  const [whatsappNumber, setWhatsappNumber] = useState('');

  // The address line may only be set by picking a Google Places suggestion --
  // except when Places isn't configured, or a real search genuinely returns
  // no suggestions, in which case manual entry is the fallback.
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [suggestionCount, setSuggestionCount] = useState(null);
  const addressNeedsSelection = placesEnabled && !addressConfirmed;

  const phoneDigits = addr.phone.replace(/\D/g, '');
  const phoneValid = phoneDigits.length >= 10;
  const whatsappDigits = whatsappNumber.replace(/\D/g, '');
  const whatsappChosen = !!whatsappOption;
  const whatsappValid = whatsappOption !== 'different' || whatsappDigits.length >= 10;

  useEffect(() => {
    if (suggestionCount === 0 && addr.line.trim()) setAddressConfirmed(true);
  }, [suggestionCount]);

  useEffect(() => {
    (async () => {
      setStoreLoading(Boolean(storeId));
      const [st, cfg, rates] = await Promise.all([
        storeId ? getStore(storeId) : Promise.resolve(null),
        getPlatformConfig(),
        getShippingRates(),
      ]);
      setStore(st);
      setConfig(cfg);
      setShippingRates(rates);
      setStoreLoading(false);
    })();
  }, [storeId]);

  const isUsGrocery = isUsGroceryStore(store);
  const currency = store ? storeCurrency(store) : (cartCurrency || 'INR');

  // For US Grocery Delivery stores, lock destination country to USA and prefill
  // (and keep in sync) the customer's verified US ZIP code.
  useEffect(() => {
    if (!store || !isUsGroceryStore(store)) return;
    setCountry('US');
    setPhoneCountry('US');
    if (usZipCode && storeServesZip(store, usZipCode)) {
      setAddr((a) => ({ ...a, pincode: usZipCode }));
    } else {
      openSwitcher(true, { view: 'us', pendingStore: store });
    }
  }, [store, usZipCode, openSwitcher]);

  if (items.length === 0) {
    return <Typography>Your cart is empty.</Typography>;
  }
  if (storeLoading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  // Shipping rules:
  // - US Grocery stores: priced in USD ($) with local delivery fee / free-delivery
  //   threshold (never India-to-US international air freight).
  // - Indian Products stores: India keeps domestic flat/free rule; other countries
  //   pay weight-based international shipping from the rate chart.
  const totalKg = cartWeightKg(items);
  const packedKg = packedWeightKg(totalKg, store?.packagingChart);
  const subtotal = +cartSubtotal(items).toFixed(2); // customer-facing (includes platform margin)
  const sellerSub = +sellerSubtotal(items).toFixed(2); // seller's own prices — commission basis
  const margin = +(subtotal - sellerSub).toFixed(2);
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
  const totals = {
    subtotal, sellerSub, margin, shipping, packagingFee, tax, commission, total, sellerNet,
  };
  const tierLabel = SERVICE_TIERS.find((t) => t.key === shippingRates?.chargedTier)?.label || 'Saver';
  const fmt = (n) => formatMoney(n, currency);
  const usZipInvalidForStore = isUsGrocery && !storeServesZip(store, addr.pincode);

  const placeOrder = async () => {
    setAttempted(true);
    if (!addr.line || !addr.city || !addr.pincode) {
      setError('Please fill in the full delivery address.');
      return;
    }
    if (isUsGrocery && !storeServesZip(store, addr.pincode)) {
      setError(`${store?.name || 'This store'} does not deliver to ZIP ${addr.pincode}. Please use an address within your verified delivery ZIP code.`);
      return;
    }
    if (addressNeedsSelection) {
      setError('Please select your address from the suggestions dropdown.');
      return;
    }
    if (!addr.notApartment && !addr.apartmentName.trim()) {
      setError('Enter the apartment name, or check "Not an apartment".');
      return;
    }
    if (!phoneValid) {
      setError('A valid phone number is required to place the order.');
      return;
    }
    if (!whatsappChosen) {
      setError('Please select a WhatsApp option.');
      return;
    }
    if (!whatsappValid) {
      setError('Enter a valid WhatsApp number, or choose "Same as phone number" / "I don\'t have WhatsApp".');
      return;
    }
    setError('');
    setPlacing(true);
    try {
      const phoneCountryDial = PHONE_COUNTRIES.find((c) => c.code === phoneCountry)?.dial || '';
      const orderData = {
        customerUid: user.uid,
        customerEmail: user.email || '', // used by the server-side order-email function
        storeId,
        storeName,
        storeType: storeTypeOf(store),
        currency,
        items: items.map((i) => ({ ...i, lineTotal: lineTotal(i) })),
        subtotal: totals.subtotal,
        sellerSubtotal: totals.sellerSub,
        marginAmount: totals.margin,
        shippingFee: totals.shipping,
        packagingFee: totals.packagingFee,
        productWeightKg: totalKg,
        packedWeightKg: packedKg,
        taxAmount: totals.tax,
        commissionAmount: totals.commission,
        sellerNetAmount: totals.sellerNet,
        total: totals.total,
        paymentMethod: PAYMENT_METHOD.COD,
        shippingAddress: {
          ...addr,
          country,
          countryName: countryName(country),
          phoneCountryCode: phoneCountryDial,
          whatsappOption,
          whatsappNumber: whatsappOption === 'different' ? whatsappDigits : '',
          whatsappCountryCode: whatsappOption === 'different'
            ? (PHONE_COUNTRIES.find((c) => c.code === whatsappCountry)?.dial || '') : '',
        },
        shipment: { courierName: '', trackingNumber: '', trackingUrl: '' },
      };
      // A Cloud Function (onNewOrderEmail) sends the operator notification
      // server-side when this doc is created — no email logic/secrets in the client.
      const ref = await createOrder(orderData);
      // Best-effort clear of the persisted cart doc.
      try { await clearCartDoc(user.uid); } catch { /* ignore */ }
      clear();
      navigate('/orders', { state: { justPlaced: ref.id } });
    } catch (e) {
      setError(e.message);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: { xs: 2.5, sm: 3.5 } }}>
        <Typography variant="overline">Secure checkout</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.7rem', sm: '2.2rem' } }}>Checkout</Typography>
        {storeName && <Typography color="text.secondary" sx={{ mt: 0.5 }}>Ordering from {storeName}</Typography>}
      </Box>
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: { xs: 2.5, md: 4 }, alignItems: { md: 'flex-start' } }}>
        <Paper variant="outlined" sx={{ p: { xs: 2.25, sm: 3.5 }, flex: 1, minWidth: 0, bgcolor: H.cream }}>
          <SectionHeading n={1}>Delivery destination &amp; address</SectionHeading>
          <Stack spacing={2}>
            <TextField
              select
              label="Country"
              value={country}
              disabled={isUsGrocery}
              onChange={(e) => setCountry(e.target.value)}
              helperText={
                isUsGrocery
                  ? 'Local US grocery delivery — delivered within verified US ZIP codes.'
                  : intl
                    ? 'International orders include shipping, charged at cost.'
                    : 'Free shipping within India (over the store threshold).'
              }
              fullWidth
            >
              {SHIPPING_COUNTRIES.map((c) => (
                <MenuItem key={c.code} value={c.code}>{c.name}</MenuItem>
              ))}
            </TextField>
            <AddressAutocomplete
              label="Address line"
              value={addr.line}
              countryCode={country}
              onChangeText={(line) => { setAddr((a) => ({ ...a, line })); setAddressConfirmed(false); }}
              onSelectPlace={(parsed) => {
                if (isUsGrocery) {
                  const pickedZip = normalizeUsZip(parsed.pincode);
                  if (pickedZip && !storeServesZip(store, pickedZip)) {
                    setAddr((a) => ({
                      ...a,
                      line: parsed.line || a.line,
                      city: parsed.city || a.city,
                    }));
                    setAddressConfirmed(false);
                    setError(`That street address is in ZIP ${pickedZip}, which ${store?.name || 'this store'} does not deliver to (verified ZIP: ${usZipCode || addr.pincode}).`);
                    return;
                  }
                  const finalZip = pickedZip || usZipCode;
                  if (pickedZip && pickedZip !== usZipCode) setUsZipCode(pickedZip);
                  setError('');
                  setAddr((a) => ({
                    ...a,
                    line: parsed.line || a.line,
                    city: parsed.city || a.city,
                    pincode: finalZip || a.pincode,
                  }));
                  setAddressConfirmed(true);
                  return;
                }
                setAddr((a) => ({
                  ...a,
                  line: parsed.line || a.line,
                  city: parsed.city || a.city,
                  pincode: parsed.pincode || a.pincode,
                }));
                setAddressConfirmed(true);
              }}
              onSuggestionsChange={setSuggestionCount}
              error={attempted && addressNeedsSelection}
              helperText={
                attempted && addressNeedsSelection
                  ? 'Please select your address from the suggestions dropdown.'
                  : placesEnabled
                    ? 'Start typing and pick your address from the suggestions.'
                    : undefined
              }
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={addr.notApartment}
                  onChange={(e) => {
                    const notApartment = e.target.checked;
                    setAddr((a) => ({
                      ...a,
                      notApartment,
                      apartmentName: notApartment ? '' : a.apartmentName,
                      apartmentNumber: notApartment ? '' : a.apartmentNumber,
                    }));
                  }}
                />
              }
              label="Not an apartment"
            />
            <TextField
              label="Apartment / building name"
              placeholder="e.g. Green Meadows Apartments"
              value={addr.apartmentName}
              onChange={(e) => setAddr({ ...addr, apartmentName: e.target.value })}
              disabled={addr.notApartment}
              error={attempted && !addr.notApartment && !addr.apartmentName.trim()}
              helperText={
                addr.notApartment
                  ? undefined
                  : "Google's address search doesn't reliably capture this — add it here."
              }
              fullWidth
            />
            <TextField
              label="Apartment / unit number"
              placeholder="e.g. Flat 4B"
              value={addr.apartmentNumber}
              onChange={(e) => setAddr({ ...addr, apartmentNumber: e.target.value })}
              disabled={addr.notApartment}
              fullWidth
            />
            <TextField
              label={country === 'US' ? 'City & State' : 'City'}
              value={addr.city}
              onChange={(e) => setAddr({ ...addr, city: e.target.value })}
              InputProps={placesEnabled && addressConfirmed ? { readOnly: true } : undefined}
              helperText={placesEnabled && !addressConfirmed ? 'Auto-filled when you select your address from Google above.' : undefined}
              fullWidth
            />
            <TextField
              label={isUsGrocery ? 'Verified US ZIP code' : (intl ? 'ZIP / Postal code' : 'Pincode')}
              value={addr.pincode}
              onChange={(e) => {
                if (isUsGrocery) return;
                setAddr({ ...addr, pincode: e.target.value });
              }}
              error={attempted && usZipInvalidForStore}
              helperText={
                isUsGrocery
                  ? `Locked to verified delivery ZIP for ${store?.name || 'this store'}.`
                  : undefined
              }
              InputProps={isUsGrocery ? {
                readOnly: true,
                endAdornment: (
                  <InputAdornment position="end">
                    <Button
                      size="small"
                      onClick={() => openSwitcher(false, { view: 'us' })}
                      sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}
                    >
                      Change ZIP
                    </Button>
                  </InputAdornment>
                ),
              } : undefined}
              fullWidth
            />
            <Box sx={{ pt: 1.5 }}>
              <SectionHeading n={2}>Contact &amp; WhatsApp coordination</SectionHeading>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                select
                label="Code"
                value={phoneCountry}
                onChange={(e) => setPhoneCountry(e.target.value)}
                sx={{ width: 130, flexShrink: 0 }}
              >
                {PHONE_COUNTRIES.map((c) => (
                  <MenuItem key={c.code} value={c.code}>{c.label}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="Phone number"
                required
                type="tel"
                value={addr.phone}
                onChange={(e) => setAddr({ ...addr, phone: e.target.value })}
                error={attempted && !phoneValid}
                helperText={
                  attempted && !phoneValid
                    ? 'A valid phone number (at least 10 digits) is required.'
                    : "We'll use this to coordinate your delivery."
                }
                fullWidth
              />
            </Box>

            <Box>
              <FormLabel
                required
                error={attempted && !whatsappChosen}
                sx={{ fontSize: 14, display: 'block', mb: 0.5 }}
              >
                WhatsApp
              </FormLabel>
              <RadioGroup
                row
                value={whatsappOption}
                onChange={(e) => setWhatsappOption(e.target.value)}
              >
                <FormControlLabel value="same" control={<Radio size="small" />} label="Same as phone number" />
                <FormControlLabel value="different" control={<Radio size="small" />} label="Different number" />
                <FormControlLabel value="none" control={<Radio size="small" />} label="I don't have WhatsApp" />
              </RadioGroup>
              {attempted && !whatsappChosen && (
                <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                  Please select a WhatsApp option.
                </Typography>
              )}
              {whatsappOption === 'different' && (
                <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                  <TextField
                    select
                    label="Code"
                    value={whatsappCountry}
                    onChange={(e) => setWhatsappCountry(e.target.value)}
                    sx={{ width: 130, flexShrink: 0 }}
                  >
                    {PHONE_COUNTRIES.map((c) => (
                      <MenuItem key={c.code} value={c.code}>{c.label}</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="WhatsApp number"
                    required
                    type="tel"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    error={attempted && !whatsappValid}
                    helperText={attempted && !whatsappValid ? 'A valid WhatsApp number (at least 10 digits) is required.' : undefined}
                    fullWidth
                  />
                </Box>
              )}
            </Box>
          </Stack>
        </Paper>

        <Paper
          variant="outlined"
          sx={{ p: { xs: 2.25, sm: 3 }, width: { xs: '100%', md: 360 }, flexShrink: 0, bgcolor: H.cream, position: { md: 'sticky' }, top: 92 }}
        >
          <Typography variant="h6" component="h2" sx={{ fontSize: '1.3rem' }}>
            Order summary
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, fontVariantNumeric: 'tabular-nums' }}>
            {items.reduce((n, i) => n + i.qty, 0)} items{isUsGrocery ? (usZipCode ? ` · ZIP ${usZipCode}` : '') : ` · ${totalKg.toFixed(2)} kg`}
          </Typography>
          <Divider sx={{ mb: 1, borderStyle: 'dashed', borderColor: H.inputBorder }} />
          <Row label="Subtotal" value={fmt(totals.subtotal)} />
          <Row
            label={isUsGrocery ? 'Local delivery' : (intl ? `Shipping to ${countryName(country)} (${tierLabel}) — ${totalKg.toFixed(2)} kg` : 'Shipping')}
            value={intl ? fmt(baseShipping) : (totals.shipping ? fmt(totals.shipping) : 'Free')}
            info={intl && (
              <Box>
                {shippingRates?.disclaimer}
                {shippingRates?.ratesAsOf ? ` (Rates as of ${shippingRates.ratesAsOf}.)` : ''}
              </Box>
            )}
          />
          {intl && totals.packagingFee > 0 && (
            <Row
              label={`Packaging (+${(packedKg - totalKg).toFixed(2)} kg)`}
              value={fmt(totals.packagingFee)}
              info={`The box and packing material add real weight that ships with your order -- ${totalKg.toFixed(2)} kg of product becomes ${packedKg.toFixed(2)} kg once packed (+${(packedKg - totalKg).toFixed(2)} kg). Since shipping is priced by weight, that extra weight adds ${fmt(totals.packagingFee)} to the shipping cost.`}
            />
          )}
          {intl && (
            <Link component="button" type="button" onClick={() => setRateChartOpen(true)}
              variant="caption" sx={{ display: 'block', mb: 0.5 }}>
              View full rate chart by weight (₹ / $) →
            </Link>
          )}
          <Row
            label="Tax"
            value={fmt(totals.tax)}
            info={`${((Number(config?.taxRate) || 0) * 100).toFixed(0)}% of the subtotal.`}
          />
          <Divider sx={{ my: 1.25, borderStyle: 'dashed', borderColor: H.inputBorder }} />
          <Row label="Total" value={fmt(totals.total)} bold />
          <Box sx={{ mt: 2 }}>
            <Chip color="secondary" label="Payment: Cash / coordinated payment" />
          </Box>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          {!emailVerified && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              Please verify your email ({user?.email}) to place your order. We sent you a link when you signed up.
              <Box sx={{ display: 'flex', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                <Button size="small" variant="outlined" onClick={resendVerify}>Resend email</Button>
                <Button size="small" variant="contained" onClick={checkVerified}>I've verified</Button>
              </Box>
              {verifyMsg && <Box sx={{ mt: 1 }}>{verifyMsg}</Box>}
            </Alert>
          )}
          <Button
            fullWidth variant="contained" size="large" sx={{ mt: 2.5, py: 1.4, fontSize: '1rem' }}
            onClick={placeOrder} disabled={placing || !emailVerified || usZipInvalidForStore}
          >
            {placing ? 'Placing order…' : `Place order · ${fmt(totals.total)}`}
          </Button>
        </Paper>
      </Box>
      <ShippingRateDialog
        open={rateChartOpen}
        onClose={() => setRateChartOpen(false)}
        country={country}
        rows={shippingRates?.countries?.[country]?.rows || []}
        chargedTier={shippingRates?.chargedTier}
        usdInrRate={shippingRates?.usdInrRate || DEFAULT_USD_INR_RATE}
        disclaimer={shippingRates?.disclaimer}
        ratesAsOf={shippingRates?.ratesAsOf}
      />
    </Box>
  );
}

function Row({ label, value, bold, info }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: bold ? 'baseline' : 'center', gap: 2, py: 0.6 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
        <Typography fontWeight={bold ? 700 : 400} color={bold ? 'text.primary' : 'text.secondary'} sx={{ fontSize: bold ? '1rem' : '0.92rem' }}>{label}</Typography>
        {info && <InfoTip title={info} />}
      </Box>
      <Typography
        sx={{
          fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: bold ? 700 : 600,
          ...(bold ? { fontFamily: "'Playfair Display', Georgia, serif", fontSize: '1.45rem' } : { fontSize: '0.95rem' }),
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

// Numbered heritage sub-heading for the checkout form sections.
function SectionHeading({ n, children }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 2 }}>
      <Box
        sx={{
          width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          bgcolor: H.terracotta.main, color: H.cream, fontWeight: 700, fontSize: '0.85rem', boxShadow: `0 0 0 3px ${H.sand}`,
        }}
      >
        {n}
      </Box>
      <Typography variant="h6" component="h2" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>{children}</Typography>
    </Box>
  );
}
