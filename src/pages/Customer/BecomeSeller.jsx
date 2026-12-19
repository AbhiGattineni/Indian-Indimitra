import { useEffect, useState } from 'react';
import {
  Box, Typography, Paper, TextField, Button, Stack, Alert, Chip, Divider, MenuItem,
} from '@mui/material';
import { useAuthStore } from '../../store/useAuthStore';
import { createStore, getStoreByOwner } from '../../firebase/db';
import { STORE_STATUS, STORE_TYPES, STORE_TYPE_LABELS } from '../../lib/constants';
import { normalizeUsZip, parseServiceableZips } from '../../lib/usGrocery';
import AddressAutocomplete from '../../components/AddressAutocomplete';

export default function BecomeSeller() {
  const { user } = useAuthStore();
  const [existing, setExisting] = useState(null);
  const [form, setForm] = useState({
    storeType: STORE_TYPES.INDIAN_PRODUCTS,
    name: '', description: '', pickupAddress: '',
    shippingFlatFee: 0, freeShippingThreshold: 0,
    baseZip: '', serviceableZipsText: '',
    pan: '', gst: '', payoutMethod: 'UPI', payoutDetails: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => { if (user) setExisting(await getStoreByOwner(user.uid)); })();
  }, [user]);

  const submit = async () => {
    const isUs = form.storeType === STORE_TYPES.US_GROCERY;
    const parsedZips = isUs ? parseServiceableZips(form.serviceableZipsText) : [];
    const baseZip = isUs ? normalizeUsZip(form.baseZip) : '';
    if (!form.name || !form.pickupAddress) {
      setError('Store name and pickup address are required.');
      return;
    }
    if (isUs && parsedZips.length === 0) {
      setError('Please enter at least one 5-digit US ZIP code you deliver to.');
      return;
    }
    setError('');
    try {
      await createStore(user.uid, {
        storeType: form.storeType,
        currency: isUs ? 'USD' : 'INR',
        name: form.name,
        description: form.description,
        pickupAddress: form.pickupAddress,
        shippingFlatFee: Number(form.shippingFlatFee) || 0,
        freeShippingThreshold: Number(form.freeShippingThreshold) || 0,
        baseZip,
        serviceableZips: parsedZips,
        sortPriority: 100,
        images: [],
        kyc: {
          pan: form.pan, gst: form.gst,
          payoutMethod: form.payoutMethod, payoutDetails: form.payoutDetails,
          docUrls: [],
        },
      });
      setSubmitted(true);
    } catch (e) {
      setError(e.message);
    }
  };

  if (existing || submitted) {
    const status = existing?.approvalStatus || STORE_STATUS.PENDING;
    return (
      <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline">Sell on Indimitra</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.7rem', sm: '2.1rem' } }}>Seller application</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>Sell your food, toys, gifts, sarees or crafts to families across India and abroad.</Typography>
      </Box>
        <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Typography sx={{ mb: 1 }}>
            Store: <strong>{existing?.name || form.name}</strong>
          </Typography>
          <Chip
            label={`Status: ${status}`}
            color={status === STORE_STATUS.APPROVED ? 'success'
              : status === STORE_STATUS.REJECTED ? 'error' : 'warning'}
          />
          {status === STORE_STATUS.PENDING && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Your application is pending admin approval. Once approved you can start listing products.
            </Alert>
          )}
          {status === STORE_STATUS.REJECTED && existing?.rejectionReason && (
            <Alert severity="error" sx={{ mt: 2 }}>Reason: {existing.rejectionReason}</Alert>
          )}
        </Paper>
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: 640, mx: 'auto' }}>
      <Box sx={{ mb: 3 }}>
        <Typography variant="overline">Sell on Indimitra</Typography>
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.7rem', sm: '2.1rem' } }}>Become a seller</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>Sell your food, toys, gifts, sarees or crafts to families across India and abroad.</Typography>
      </Box>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 3.5 } }}>
        <Stack spacing={2}>
          <Typography variant="h6" component="h2">Your store</Typography>
          <TextField
            select label="Business type" value={form.storeType}
            onChange={(e) => setForm({ ...form, storeType: e.target.value })}
          >
            <MenuItem value={STORE_TYPES.INDIAN_PRODUCTS}>{STORE_TYPE_LABELS.indian_products} (₹ INR)</MenuItem>
            <MenuItem value={STORE_TYPES.US_GROCERY}>{STORE_TYPE_LABELS.us_grocery} ($ USD)</MenuItem>
          </TextField>
          <TextField label="Store name" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Description" multiline rows={2} value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <AddressAutocomplete
            label="Pickup / store address (Google Search)"
            value={form.pickupAddress}
            countryCode={form.storeType === STORE_TYPES.US_GROCERY ? 'US' : 'IN'}
            onChangeText={(pickupAddress) => setForm((f) => ({ ...f, pickupAddress }))}
            onSelectPlace={(parsed) => {
              const zip = normalizeUsZip(parsed.pincode);
              setForm((f) => ({
                ...f,
                pickupAddress: parsed.formattedAddress || [parsed.line, parsed.city, parsed.pincode].filter(Boolean).join(', '),
                ...(f.storeType === STORE_TYPES.US_GROCERY && zip
                  ? {
                      baseZip: f.baseZip || zip,
                      serviceableZipsText: f.serviceableZipsText.trim() ? f.serviceableZipsText : zip,
                    }
                  : {}),
              }));
            }}
            helperText="Start typing and pick your store address from Google suggestions."
          />
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              label={form.storeType === STORE_TYPES.US_GROCERY ? 'Local delivery fee ($)' : 'Flat shipping fee (₹)'}
              type="number" value={form.shippingFlatFee}
              onChange={(e) => setForm({ ...form, shippingFlatFee: e.target.value })} fullWidth
            />
            <TextField
              label={form.storeType === STORE_TYPES.US_GROCERY ? 'Free delivery over ($)' : 'Free shipping over (₹)'}
              type="number" value={form.freeShippingThreshold}
              onChange={(e) => setForm({ ...form, freeShippingThreshold: e.target.value })} fullWidth
            />
          </Box>
          {form.storeType === STORE_TYPES.US_GROCERY && (
            <>
              <TextField
                label="Store base US ZIP code"
                placeholder="e.g. 75035"
                value={form.baseZip}
                onChange={(e) => setForm({ ...form, baseZip: e.target.value })}
              />
              <TextField
                label="Serviceable 5-digit US ZIP codes"
                placeholder="e.g. 75035, 75034, 75024"
                multiline minRows={2}
                value={form.serviceableZipsText}
                onChange={(e) => setForm({ ...form, serviceableZipsText: e.target.value })}
                helperText={`${parseServiceableZips(form.serviceableZipsText).length} valid 5-digit US ZIP codes entered.`}
              />
            </>
          )}
          <Divider sx={{ pt: 1 }} />
          <Box>
            <Typography variant="h6" component="h2">KYC &amp; payout</Typography>
            <Typography variant="body2" color="text.secondary">Informational for now — payments are coordinated in cash.</Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField label="PAN" value={form.pan}
              onChange={(e) => setForm({ ...form, pan: e.target.value })} fullWidth />
            <TextField label="GST (optional)" value={form.gst}
              onChange={(e) => setForm({ ...form, gst: e.target.value })} fullWidth />
          </Box>
          <TextField label="Payout details (UPI ID / bank a/c)" value={form.payoutDetails}
            onChange={(e) => setForm({ ...form, payoutDetails: e.target.value })} />
          {error && <Alert severity="error">{error}</Alert>}
          <Button variant="contained" size="large" onClick={submit}>Submit application</Button>
        </Stack>
      </Paper>
    </Box>
  );
}
