import { useEffect, useState } from 'react';
import {
  Box, Typography, Tabs, Tab, Table, TableBody, TableCell, TableHead, TableRow, IconButton, TableContainer,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, Stack, Chip, Button,
  CircularProgress, Alert, InputAdornment, FormControl, InputLabel, Select, OutlinedInput, Checkbox, ListItemText,
  TablePagination, Switch, FormControlLabel, Tooltip,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import CategoryIcon from '@mui/icons-material/Category';
import ViewCarouselIcon from '@mui/icons-material/ViewCarousel';
import { writeBatch, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useAuthStore } from '../../store/useAuthStore';
import { useStoreSelection } from '../../store/useStoreSelection';
import {
  listStores, updateStore, createStore, getUserByEmail, addPendingStoreOwner, setUserRole, listUsersByRole,
  listAllProducts, listAllCategories, createProduct, updateProduct, deleteProduct,
} from '../../firebase/db';
import { formatMoney, effectiveMargin } from '../../lib/calculations';
import {
  PRODUCT_STATUS, STORE_STATUS, ROLES, UNIT_TYPES, unitTypeShortLabel,
  STORE_TYPES, STORE_TYPE_LABELS, storeTypeOf, isUsGroceryStore, storeCurrency, currencySymbol,
  isStoreListed,
} from '../../lib/constants';
import {
  normalizeUsZip, parseServiceableZips, formatServiceableZips,
} from '../../lib/usGrocery';
import PackagingChartEditor from '../../components/PackagingChartEditor';
import StoreCategoriesEditor from '../../components/StoreCategoriesEditor';
import StoreBannersEditor from '../../components/StoreBannersEditor';
import {
  slugify, storeSlug, storeUrl, slugProblem,
} from '../../lib/storeLinks';
import LinkIcon from '@mui/icons-material/Link';
import ProductImagesField from '../../components/ProductImagesField';
import { productImages, imageFields } from '../../lib/productImages';
import StaffProductGrid, { ProductViewToggle, useProductViewMode } from '../../components/StaffProductGrid';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';

export default function Catalog() {
  const [tab, setTab] = useState('stores');
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [s, p, c] = await Promise.all([listStores(), listAllProducts(), listAllCategories()]);
    setStores(s);
    setProducts(p);
    setCategories(c);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  const storeNameById = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  const currencyByStoreId = Object.fromEntries(stores.map((s) => [s.id, storeCurrency(s)]));

  return (
    <Box>
      <Typography variant="h5" gutterBottom>Stores & products</Typography>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tab value="stores" label="Stores" />
        <Tab value="products" label="Products" />
      </Tabs>

      {tab === 'stores' && <StoresTab stores={stores} onSaved={load} />}
      {tab === 'products' && (
        <ProductsTab
          products={products} categories={categories} stores={stores}
          storeNameById={storeNameById} currencyByStoreId={currencyByStoreId} onSaved={load}
        />
      )}
    </Box>
  );
}

/* ---------------- Stores ---------------- */

// Multi-select of FDMs, shared by the Add-store and Edit-store dialogs.
function FdmAssignSelect({ idPrefix, fdms, value, onChange }) {
  const labelId = `${idPrefix}-fdms-label`;
  return (
    <FormControl fullWidth>
      <InputLabel id={labelId}>Assign managers (optional)</InputLabel>
      <Select
        labelId={labelId}
        multiple
        input={<OutlinedInput label="Assign managers (optional)" />}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        renderValue={(selected) => fdms
          .filter((f) => selected.includes(f.id))
          .map((f) => f.displayName || f.email)
          .join(', ')}
      >
        {fdms.length === 0 ? (
          <MenuItem disabled>No managers yet — add one under Managers.</MenuItem>
        ) : fdms.map((f) => (
          <MenuItem key={f.id} value={f.id}>
            <Checkbox checked={value.includes(f.id)} />
            <ListItemText primary={f.displayName || f.email} secondary={f.email} />
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

const EMPTY_STORE = {
  storeType: STORE_TYPES.INDIAN_PRODUCTS,
  name: '', description: '', pickupAddress: '', shippingFlatFee: 0, freeShippingThreshold: 0,
  baseZip: '', serviceableZipsText: '', sortPriority: 100,
  approvalStatus: STORE_STATUS.PENDING, listed: true, fdmUids: [], slug: '',
};

const EMPTY_NEW_STORE = {
  storeType: STORE_TYPES.INDIAN_PRODUCTS,
  ownerEmail: '', name: '', description: '', pickupAddress: '',
  shippingFlatFee: 0, freeShippingThreshold: 0,
  baseZip: '', serviceableZipsText: '', sortPriority: 100,
  fdmUids: [],
};

function StoresTab({ stores, onSaved }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_STORE);
  const [error, setError] = useState('');
  const [bannersStore, setBannersStore] = useState(null);
  const [packagingStore, setPackagingStore] = useState(null);
  const [categoriesStore, setCategoriesStore] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_NEW_STORE);
  const [addSaving, setAddSaving] = useState(false);
  const [addError, setAddError] = useState('');
  const [fdms, setFdms] = useState([]);
  const [seeding, setSeeding] = useState(false);
  const [seedMsg, setSeedMsg] = useState('');
  const [seedTarget, setSeedTarget] = useState('');
  const [togglingId, setTogglingId] = useState(null);
  const adminUser = useAuthStore((s) => s.user);
  const refreshGlobalStores = useStoreSelection((s) => s.refreshStores);

  // Default the test-product importer to the user's existing US Grocery store
  // (e.g. "Indian Grocery Delivery") if one exists, otherwise to creating a new
  // "India Cash & Carry" US Grocery store.
  useEffect(() => {
    if (seedTarget) return;
    const existingUs = stores.find((s) => isUsGroceryStore(s));
    setSeedTarget(existingUs ? existingUs.id : '__new_icc__');
  }, [stores, seedTarget]);

  const seedIndiaCashAndCarry = async () => {
    setSeeding(true);
    setSeedMsg('');
    try {
      const res = await fetch('/__seed_icc.json');
      if (!res.ok) throw new Error('Seed payload not found');
      const data = await res.json();
      const batch = writeBatch(db);

      let targetStoreId = seedTarget;
      let targetOwnerUid = adminUser?.uid || '';
      let targetLabel = '';

      if (!targetStoreId || targetStoreId === '__new_icc__') {
        const { id: defaultId, ...storeFields } = data.store;
        targetStoreId = defaultId;
        targetLabel = storeFields.name;
        batch.set(doc(db, 'stores', targetStoreId), {
          ...storeFields,
          ownerUid: targetOwnerUid,
          createdAt: serverTimestamp(),
        }, { merge: true });
      } else {
        const existing = stores.find((s) => s.id === targetStoreId);
        targetOwnerUid = existing?.ownerUid || targetOwnerUid;
        targetLabel = existing?.name || targetStoreId;
      }

      for (const cat of data.categories) {
        const scopedCatId = `${targetStoreId}_${cat.id}`;
        batch.set(doc(db, 'categories', scopedCatId), {
          storeId: targetStoreId,
          name: cat.name,
          enabled: true,
          createdAt: serverTimestamp(),
        }, { merge: true });
      }
      for (const prod of data.products) {
        const { id: prodId, categoryId, ...prodFields } = prod;
        const scopedProdId = `${targetStoreId}_${prodId}`;
        const scopedCatId = `${targetStoreId}_${categoryId}`;
        batch.set(doc(db, 'products', scopedProdId), {
          ...prodFields,
          categoryId: scopedCatId,
          storeId: targetStoreId,
          ownerUid: targetOwnerUid,
          createdAt: serverTimestamp(),
        }, { merge: true });
      }
      await batch.commit();
      await refreshGlobalStores();
      setSeedMsg(`Loaded ${data.categories.length} categories and ${data.products.length} India Cash & Carry test products into "${targetLabel}".`);
      onSaved();
    } catch (e) {
      setSeedMsg(`Seed error: ${e.message}`);
    } finally {
      setSeeding(false);
    }
  };

  useEffect(() => { listUsersByRole(ROLES.FDM).then(setFdms); }, []);

  const openEdit = (s) => {
    setEditing(s);
    setForm({
      ...EMPTY_STORE,
      ...s,
      storeType: storeTypeOf(s),
      baseZip: s.baseZip || '',
      serviceableZipsText: formatServiceableZips(s.serviceableZips || []),
      sortPriority: s.sortPriority ?? 100,
      listed: isStoreListed(s),
      fdmUids: s.fdmUids || [],
      slug: storeSlug(s),
    });
    setError('');
    setOpen(true);
  };

  const openAdd = () => { setAddForm(EMPTY_NEW_STORE); setAddError(''); setAddOpen(true); };

  const toggleStoreListed = async (store) => {
    const currentlyListed = isStoreListed(store);
    const nextListed = !currentlyListed;
    if (!nextListed) {
      const ok = window.confirm(
        `Delist "${store.name}" from the storefront?\n\nCustomers will no longer see this store or its products, while all past orders, reviews, and history remain intact. You can re-list it anytime.`
      );
      if (!ok) return;
    }
    setTogglingId(store.id);
    try {
      await updateStore(store.id, { listed: nextListed });
      await refreshGlobalStores();
      onSaved();
    } finally {
      setTogglingId(null);
    }
  };

  // Onboard a business directly (skipping the pending-approval queue): looks
  // up the owner by email (or leaves the store waiting for them), promotes
  // a plain customer to seller (same as SellerApprovals' approve()), and
  // optionally assigns one or more FDMs to run it right away.
  const createStoreDirect = async () => {
    const email = addForm.ownerEmail.trim().toLowerCase();
    const isUs = addForm.storeType === STORE_TYPES.US_GROCERY;
    const parsedZips = isUs ? parseServiceableZips(addForm.serviceableZipsText) : [];
    const normalizedBaseZip = isUs ? normalizeUsZip(addForm.baseZip) : '';
    if (!email || !addForm.name || !addForm.pickupAddress) {
      setAddError('Owner email, store name and pickup address are required.');
      return;
    }
    if (isUs && addForm.baseZip.trim() && !normalizedBaseZip) {
      setAddError('Base store ZIP code must be a valid 5-digit US ZIP code (e.g. 75035).');
      return;
    }
    if (isUs && parsedZips.length === 0) {
      setAddError('Enter at least one valid 5-digit US ZIP code that this US Grocery store delivers to.');
      return;
    }
    setAddSaving(true);
    setAddError('');
    try {
      // The owner may not have an account yet: the store is created now and
      // claimed automatically the first time they sign in with this email
      // (claimPendingStores Cloud Function, verified email required).
      const owner = await getUserByEmail(email);
      // Readable link from the name; add -2, -3... if another store has it.
      const base = slugify(addForm.name) || 'store';
      let slug = base;
      for (let n = 2; stores.some((x) => storeSlug(x) === slug); n += 1) slug = `${base}-${n}`;
      const ref = await createStore(owner ? owner.id : '', {
        slug,
        storeType: addForm.storeType,
        currency: isUs ? 'USD' : 'INR',
        name: addForm.name,
        description: addForm.description,
        pickupAddress: addForm.pickupAddress,
        shippingFlatFee: Number(addForm.shippingFlatFee) || 0,
        freeShippingThreshold: Number(addForm.freeShippingThreshold) || 0,
        baseZip: normalizedBaseZip,
        serviceableZips: parsedZips,
        sortPriority: isUs ? (Number(addForm.sortPriority) || 100) : 100,
        images: [],
        approvalStatus: STORE_STATUS.APPROVED,
        listed: true,
        fdmUids: addForm.fdmUids,
      });
      if (owner) {
        if (owner.role === ROLES.CUSTOMER) await setUserRole(owner.id, ROLES.SELLER);
      } else {
        await addPendingStoreOwner(email, ref.id);
      }
      await refreshGlobalStores();
      setAddOpen(false);
      onSaved();
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAddSaving(false);
    }
  };

  const [copiedId, setCopiedId] = useState(null);
  const copyLink = async (s) => {
    try { await navigator.clipboard.writeText(storeUrl(s)); setCopiedId(s.id); setTimeout(() => setCopiedId(null), 1500); } catch { window.prompt('Store link', storeUrl(s)); }
  };

  const save = async () => {
    const problem = slugProblem(form.slug, stores, editing.id);
    if (problem) { setError(`Store link: ${problem}`); return; }
    const isUs = form.storeType === STORE_TYPES.US_GROCERY;
    const parsedZips = isUs ? parseServiceableZips(form.serviceableZipsText) : [];
    const normalizedBaseZip = isUs ? normalizeUsZip(form.baseZip) : '';
    if (isUs && form.baseZip.trim() && !normalizedBaseZip) {
      setError('Base store ZIP code must be a valid 5-digit US ZIP code (e.g. 75035).');
      return;
    }
    if (isUs && form.approvalStatus === STORE_STATUS.APPROVED && parsedZips.length === 0) {
      setError('Enter at least one valid 5-digit US ZIP code that this US Grocery store delivers to.');
      return;
    }
    try {
      await updateStore(editing.id, {
        slug: form.slug,
        storeType: form.storeType,
        currency: isUs ? 'USD' : 'INR',
        name: form.name,
        description: form.description,
        pickupAddress: form.pickupAddress,
        shippingFlatFee: Number(form.shippingFlatFee) || 0,
        freeShippingThreshold: Number(form.freeShippingThreshold) || 0,
        baseZip: normalizedBaseZip,
        serviceableZips: parsedZips,
        sortPriority: isUs ? (Number(form.sortPriority) || 100) : 100,
        approvalStatus: form.approvalStatus,
        listed: Boolean(form.listed),
        fdmUids: form.fdmUids,
      });
      await refreshGlobalStores();
      setOpen(false);
      onSaved();
    } catch (e) {
      setError(e.message);
    }
  };

  const storesPager = usePagination(stores, {
    initialPageSize: 20,
    pageSizeOptions: [10, 20, 50, 100],
  });

  return (
    <>
      {seedMsg && <Alert severity={seedMsg.startsWith('Seed error') ? 'error' : 'success'} sx={{ mb: 2 }}>{seedMsg}</Alert>}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <TextField
            select
            size="small"
            label="Import ICC test catalog into"
            value={seedTarget || '__new_icc__'}
            onChange={(e) => setSeedTarget(e.target.value)}
            sx={{ minWidth: 260 }}
          >
            {stores.map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name} ({isUsGroceryStore(s) ? 'US Grocery $' : 'Indian ₹'})
              </MenuItem>
            ))}
            <MenuItem value="__new_icc__">+ Create new US store: India Cash &amp; Carry (Bay Area ZIPs)</MenuItem>
          </TextField>
          <Button variant="outlined" onClick={seedIndiaCashAndCarry} disabled={seeding}>
            {seeding ? 'Loading 139 products…' : 'Load 139 ICC Test Products'}
          </Button>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add store</Button>
      </Box>

      <TableContainer>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Business type</TableCell>
              <TableCell>Pickup address</TableCell>
              <TableCell align="right">Flat shipping</TableCell>
              <TableCell align="right">Free-ship over</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Visibility</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {storesPager.pagedItems.map((s) => {
              const isUs = isUsGroceryStore(s);
              const cur = storeCurrency(s);
              const zipCount = Array.isArray(s.serviceableZips) ? s.serviceableZips.length : 0;
              const listed = isStoreListed(s);
              return (
              <TableRow key={s.id} sx={{ opacity: listed ? 1 : 0.65 }}>
                <TableCell>{s.name}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    color={isUs ? 'info' : 'default'}
                    variant="outlined"
                    label={isUs ? `US Grocery ($) · ${zipCount} ZIPs` : 'Indian Products (₹)'}
                  />
                </TableCell>
                <TableCell>{s.pickupAddress}</TableCell>
                <TableCell align="right">{formatMoney(s.shippingFlatFee, cur)}</TableCell>
                <TableCell align="right">{formatMoney(s.freeShippingThreshold, cur)}</TableCell>
                <TableCell><Chip size="small" label={s.approvalStatus} /></TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title={listed ? 'Click to delist store from storefront (keeps order history)' : 'Click to list store back on storefront'}>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                      <Switch
                        size="small"
                        color="success"
                        checked={listed}
                        disabled={togglingId === s.id}
                        onChange={() => toggleStoreListed(s)}
                        inputProps={{ 'aria-label': listed ? `Delist ${s.name}` : `List ${s.name}` }}
                      />
                      <Chip
                        size="small"
                        label={listed ? 'Listed' : 'Delisted'}
                        color={listed ? 'success' : 'default'}
                        variant={listed ? 'filled' : 'outlined'}
                      />
                    </Box>
                  </Tooltip>
                </TableCell>
                <TableCell align="right">
                  <IconButton onClick={() => openEdit(s)}><EditIcon /></IconButton>
                  <IconButton onClick={() => copyLink(s)} title={copiedId === s.id ? 'Copied!' : `Copy store link (/store/${storeSlug(s)})`} color={copiedId === s.id ? 'success' : 'default'}>
                    <LinkIcon />
                  </IconButton>
                  <IconButton onClick={() => setBannersStore(s)} title="Banners">
                    <ViewCarouselIcon />
                  </IconButton>
                  <IconButton onClick={() => setCategoriesStore(s)} title="Categories">
                    <CategoryIcon />
                  </IconButton>
                  <IconButton onClick={() => setPackagingStore(s)} title="Packaging chart">
                    <Inventory2Icon />
                  </IconButton>
                </TableCell>
              </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {stores.length > 0 && <TablePagination {...storesPager.tablePaginationProps} />}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit store</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              select label="Business type" value={form.storeType}
              onChange={(e) => setForm({ ...form, storeType: e.target.value })}
            >
              <MenuItem value={STORE_TYPES.INDIAN_PRODUCTS}>{STORE_TYPE_LABELS.indian_products} (₹ INR)</MenuItem>
              <MenuItem value={STORE_TYPES.US_GROCERY}>{STORE_TYPE_LABELS.us_grocery} ($ USD)</MenuItem>
            </TextField>
            <TextField label="Name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField
              label="Store link" value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-') })}
              error={!!slugProblem(form.slug, stores, editing?.id)}
              helperText={slugProblem(form.slug, stores, editing?.id)
                || `${window.location.origin}/store/${form.slug} — changing it breaks links already shared.`}
              InputProps={{ startAdornment: <InputAdornment position="start">/store/</InputAdornment> }}
            />
            <TextField label="Description" multiline rows={2} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <TextField
              label="Pickup / store address"
              value={form.pickupAddress}
              onChange={(e) => setForm({ ...form, pickupAddress: e.target.value })}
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
                <Box sx={{ display: 'flex', gap: 2 }}>
                  <TextField
                    label="Store base US ZIP code"
                    placeholder="e.g. 75035"
                    value={form.baseZip}
                    onChange={(e) => setForm({ ...form, baseZip: e.target.value })}
                    helperText="Used to sort matching stores nearest-first to the customer's ZIP."
                    fullWidth
                  />
                  <TextField
                    label="Sort priority (optional)"
                    type="number"
                    value={form.sortPriority}
                    onChange={(e) => setForm({ ...form, sortPriority: e.target.value })}
                    helperText="Lower = shown first (default 100)."
                    sx={{ width: 200 }}
                  />
                </Box>
                <TextField
                  label="Serviceable 5-digit US ZIP codes"
                  placeholder="e.g. 75035, 75034, 75024 or 75033-75036"
                  multiline
                  minRows={2}
                  value={form.serviceableZipsText}
                  onChange={(e) => setForm({ ...form, serviceableZipsText: e.target.value })}
                  helperText={`${parseServiceableZips(form.serviceableZipsText).length} valid 5-digit US ZIP codes configured (comma, space, newline, or range like 75033-75036).`}
                  fullWidth
                />
              </>
            )}
            <TextField select label="Approval status" value={form.approvalStatus}
              onChange={(e) => setForm({ ...form, approvalStatus: e.target.value })}>
              {Object.values(STORE_STATUS).map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
            </TextField>
            <FormControlLabel
              control={
                <Switch
                  color="success"
                  checked={Boolean(form.listed)}
                  onChange={(e) => setForm({ ...form, listed: e.target.checked })}
                />
              }
              label={form.listed ? 'Listed on storefront (visible to customers)' : 'Delisted (hidden from customers; past orders & history preserved)'}
            />
            <FdmAssignSelect
              idPrefix="edit-store"
              fdms={fdms}
              value={form.fdmUids}
              onChange={(fdmUids) => setForm({ ...form, fdmUids })}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add store</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              select label="Business type" value={addForm.storeType}
              onChange={(e) => setAddForm({ ...addForm, storeType: e.target.value })}
            >
              <MenuItem value={STORE_TYPES.INDIAN_PRODUCTS}>{STORE_TYPE_LABELS.indian_products} (₹ INR)</MenuItem>
              <MenuItem value={STORE_TYPES.US_GROCERY}>{STORE_TYPE_LABELS.us_grocery} ($ USD)</MenuItem>
            </TextField>
            <TextField
              label="Owner's email" value={addForm.ownerEmail}
              onChange={(e) => setAddForm({ ...addForm, ownerEmail: e.target.value })}
              helperText="No account needed yet: the store links to them when they first sign in with this email."
            />
            <TextField label="Name" value={addForm.name}
              onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} />
            <TextField label="Description" multiline rows={2} value={addForm.description}
              onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} />
            <TextField
              label="Pickup / store address"
              value={addForm.pickupAddress}
              onChange={(e) => setAddForm({ ...addForm, pickupAddress: e.target.value })}
            />
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label={addForm.storeType === STORE_TYPES.US_GROCERY ? 'Local delivery fee ($)' : 'Flat shipping fee (₹)'}
                type="number" value={addForm.shippingFlatFee}
                onChange={(e) => setAddForm({ ...addForm, shippingFlatFee: e.target.value })} fullWidth
              />
              <TextField
                label={addForm.storeType === STORE_TYPES.US_GROCERY ? 'Free delivery over ($)' : 'Free shipping over (₹)'}
                type="number" value={addForm.freeShippingThreshold}
                onChange={(e) => setAddForm({ ...addForm, freeShippingThreshold: e.target.value })} fullWidth
              />
            </Box>
            {addForm.storeType === STORE_TYPES.US_GROCERY && (
              <>
                <Box sx={{ display: 'flex', gap: 2 }}>
                  <TextField
                    label="Store base US ZIP code"
                    placeholder="e.g. 75035"
                    value={addForm.baseZip}
                    onChange={(e) => setAddForm({ ...addForm, baseZip: e.target.value })}
                    helperText="Used to sort matching stores nearest-first to the customer's ZIP."
                    fullWidth
                  />
                  <TextField
                    label="Sort priority (optional)"
                    type="number"
                    value={addForm.sortPriority}
                    onChange={(e) => setAddForm({ ...addForm, sortPriority: e.target.value })}
                    helperText="Lower = shown first (default 100)."
                    sx={{ width: 200 }}
                  />
                </Box>
                <TextField
                  label="Serviceable 5-digit US ZIP codes"
                  placeholder="e.g. 75035, 75034, 75024 or 75033-75036"
                  multiline
                  minRows={2}
                  value={addForm.serviceableZipsText}
                  onChange={(e) => setAddForm({ ...addForm, serviceableZipsText: e.target.value })}
                  helperText={`${parseServiceableZips(addForm.serviceableZipsText).length} valid 5-digit US ZIP codes configured (comma, space, newline, or range like 75033-75036).`}
                  fullWidth
                />
              </>
            )}
            <FdmAssignSelect
              idPrefix="add-store"
              fdms={fdms}
              value={addForm.fdmUids}
              onChange={(fdmUids) => setAddForm({ ...addForm, fdmUids })}
            />
            <Typography variant="caption" color="text.secondary">
              Created as approved — skips the pending-approval queue. Add banners and a packaging chart
              afterward from the store's row.
            </Typography>
            {addError && <Alert severity="error">{addError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createStoreDirect} disabled={addSaving}>
            {addSaving ? 'Adding…' : 'Add store'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!packagingStore} onClose={() => setPackagingStore(null)} fullWidth maxWidth="md">
        <DialogTitle>Packaging chart{packagingStore ? ` — ${packagingStore.name}` : ''}</DialogTitle>
        <DialogContent>
          {packagingStore && (
            <PackagingChartEditor
              store={packagingStore}
              onSaved={onSaved}
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPackagingStore(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!bannersStore} onClose={() => setBannersStore(null)} fullWidth maxWidth="md">
        <DialogTitle>Banners{bannersStore ? ` — ${bannersStore.name}` : ''}</DialogTitle>
        <DialogContent>
          {bannersStore && (
            <StoreBannersEditor store={bannersStore} onSaved={onSaved} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBannersStore(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!categoriesStore} onClose={() => setCategoriesStore(null)} fullWidth maxWidth="sm">
        <DialogTitle>Categories{categoriesStore ? ` — ${categoriesStore.name}` : ''}</DialogTitle>
        <DialogContent>
          {categoriesStore && (
            <StoreCategoriesEditor store={categoriesStore} onChanged={onSaved} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCategoriesStore(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/* ---------------- Products ---------------- */

const EMPTY_PRODUCT = {
  name: '', description: '', categoryId: '', unitType: 'weight', price: 0, margin: 0, compareAtPrice: '',
  weightPerUnitKg: '', quantity: 0, unit: 'unit', images: [],
  status: PRODUCT_STATUS.ACTIVE, warning: '',
};

const EMPTY_NEW_PRODUCT = {
  storeId: '', name: '', description: '', categoryId: '', unitType: 'weight', price: 0, margin: 0, compareAtPrice: '',
  weightPerUnitKg: '', quantity: 0, unit: 'unit',
  status: PRODUCT_STATUS.ACTIVE, warning: '', images: [],
};

function ProductsTab({ products, categories, stores, storeNameById, currencyByStoreId, onSaved }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [view, setView] = useProductViewMode();
  const [addUploading, setAddUploading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_NEW_PRODUCT);
  const [addError, setAddError] = useState('');
  const [addSaving, setAddSaving] = useState(false);

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      ...EMPTY_PRODUCT,
      ...p,
      margin: effectiveMargin(p),
      compareAtPrice: p.compareAtPrice || '',
      images: productImages(p),
    });
    setError('');
    setOpen(true);
  };

  const openAdd = () => { setAddForm(EMPTY_NEW_PRODUCT); setAddError(''); setAddOpen(true); };

  // Only that store's own enabled categories are offered -- plus, for the
  // edit dialog, whatever category the product is already set to (even if
  // since disabled, or a pre-per-store-categories legacy one), so the field
  // doesn't just go blank for existing data.
  const categoryOptions = (storeId, currentId) => {
    const opts = categories.filter((c) => c.storeId === storeId && c.enabled !== false);
    if (currentId && !opts.some((c) => c.id === currentId)) {
      const current = categories.find((c) => c.id === currentId);
      if (current) opts.push(current);
    }
    return opts;
  };

  const createProductDirect = async () => {
    if (!addForm.storeId || !addForm.name || !addForm.categoryId) {
      setAddError('Store, name and category are required.');
      return;
    }
    const targetStore = stores.find((s) => s.id === addForm.storeId);
    if (!isUsGroceryStore(targetStore) && addForm.unitType !== 'weight' && !(Number(addForm.weightPerUnitKg) > 0)) {
      setAddError(`Shipping weight per ${unitTypeShortLabel(addForm.unitType)} is required for a ${addForm.unitType} product.`);
      return;
    }
    setAddSaving(true);
    setAddError('');
    try {
      const store = stores.find((s) => s.id === addForm.storeId);
      await createProduct({
        storeId: addForm.storeId,
        ownerUid: store?.ownerUid || '',
        name: addForm.name,
        description: addForm.description,
        categoryId: addForm.categoryId,
        unitType: addForm.unitType,
        price: Number(addForm.price) || 0,
        margin: Number(addForm.margin) || 0,
        compareAtPrice: Number(addForm.compareAtPrice) || 0,
        weightPerUnitKg: addForm.unitType === 'weight' ? 0 : Number(addForm.weightPerUnitKg) || 0,
        quantity: Number(addForm.quantity) || 0,
        unit: addForm.unit,
        ...imageFields(addForm.images),
        status: addForm.status,
        warning: addForm.warning,
      });
      setAddOpen(false);
      onSaved();
    } catch (e) {
      setAddError(e.message);
    } finally {
      setAddSaving(false);
    }
  };

  const save = async () => {
    if (!form.name || !form.categoryId) { setError('Name and category are required.'); return; }
    const editingStore = stores.find((s) => s.id === editing?.storeId);
    if (!isUsGroceryStore(editingStore) && form.unitType !== 'weight' && !(Number(form.weightPerUnitKg) > 0)) {
      setError(`Shipping weight per ${unitTypeShortLabel(form.unitType)} is required for a ${form.unitType} product.`);
      return;
    }
    try {
      await updateProduct(editing.id, {
        name: form.name, description: form.description, categoryId: form.categoryId,
        unitType: form.unitType, price: Number(form.price) || 0, margin: Number(form.margin) || 0,
        compareAtPrice: Number(form.compareAtPrice) || 0,
        weightPerUnitKg: form.unitType === 'weight' ? 0 : Number(form.weightPerUnitKg) || 0,
        quantity: Number(form.quantity) || 0,
        unit: form.unit, ...imageFields(form.images), status: form.status, warning: form.warning,
      });
      setOpen(false);
      onSaved();
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this product?')) return;
    await deleteProduct(id);
    onSaved();
  };

  const filtered = products.filter((p) => {
    if (storeFilter !== 'all' && p.storeId !== storeFilter) return false;
    const q = search.toLowerCase();
    return p.name?.toLowerCase().includes(q) || (storeNameById[p.storeId] || '').toLowerCase().includes(q);
  });
  const pager = usePagination(filtered, {
    initialPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100],
    resetDeps: [search, storeFilter],
  });

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField
            placeholder="Search products or stores"
            size="small"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ minWidth: 260 }}
            InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
          />
          <TextField
            select size="small" label="Store" value={storeFilter}
            onChange={(e) => setStoreFilter(e.target.value)}
            sx={{ minWidth: 200 }}
          >
            <MenuItem value="all">All stores</MenuItem>
            {stores.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </TextField>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <ProductViewToggle value={view} onChange={setView} />
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add product</Button>
        </Box>
      </Box>

      {view === 'grid' ? (
        <>
          <StaffProductGrid
            products={pager.pagedItems} onEdit={openEdit} onDelete={remove}
            storeNameById={storeNameById} currencyByStoreId={currencyByStoreId}
          />
          <ListPagination
            page={pager.page}
            pageCount={pager.pageCount}
            total={pager.total}
            startIndex={pager.startIndex}
            endIndex={pager.endIndex}
            onPageChange={pager.setPage}
            label="products"
          />
        </>
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Image</TableCell>
                  <TableCell>Name</TableCell>
                  <TableCell>Store</TableCell>
                  <TableCell align="right">Price</TableCell>
                  <TableCell align="right">Stock</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {pager.pagedItems.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.imageUrl && (
                        <Box component="img" src={p.imageUrl} loading="lazy" sx={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 1 }} />
                      )}
                    </TableCell>
                    <TableCell>{p.name}</TableCell>
                    <TableCell>{storeNameById[p.storeId] || p.storeId}</TableCell>
                    <TableCell align="right">{formatMoney(p.price, currencyByStoreId[p.storeId])}/{unitTypeShortLabel(p.unitType)}</TableCell>
                    <TableCell align="right">{p.quantity} {p.unit}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={p.status}
                        color={p.status === PRODUCT_STATUS.ACTIVE ? 'success' : 'error'}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton onClick={() => openEdit(p)}><EditIcon /></IconButton>
                      <IconButton onClick={() => remove(p.id)}><DeleteIcon /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {filtered.length > 0 && <TablePagination {...pager.tablePaginationProps} />}
        </>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Edit product</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label="Description" multiline rows={2} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <TextField select label="Category" value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              {categoryOptions(editing?.storeId, form.categoryId).map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
              ))}
            </TextField>
            <TextField select label="Sold by" value={form.unitType}
              onChange={(e) => setForm({ ...form, unitType: e.target.value })}>
              {UNIT_TYPES.map((u) => <MenuItem key={u.value} value={u.value}>{u.label}</MenuItem>)}
            </TextField>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label={`Seller price (${currencySymbol(currencyByStoreId[editing?.storeId])}/${unitTypeShortLabel(form.unitType)})`} type="number"
                value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} fullWidth
              />
              <TextField
                label={`Platform margin (${currencySymbol(currencyByStoreId[editing?.storeId])}/${unitTypeShortLabel(form.unitType)})`} type="number"
                value={form.margin} onChange={(e) => setForm({ ...form, margin: e.target.value })} fullWidth
                helperText="Added to seller price; customers see the combined price only."
              />
            </Box>
            <TextField
              label={`Original / MRP price (${currencySymbol(currencyByStoreId[editing?.storeId])}/${unitTypeShortLabel(form.unitType)}, optional)`}
              type="number"
              value={form.compareAtPrice}
              onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
              helperText="Set higher than the customer price to show a % OFF badge and feature this item under Best Deals."
              fullWidth
            />
            {form.unitType !== 'weight' && !isUsGroceryStore(stores.find((s) => s.id === editing?.storeId)) && (
              <TextField
                label={`Shipping weight per ${unitTypeShortLabel(form.unitType)} (kg)`} type="number"
                value={form.weightPerUnitKg}
                onChange={(e) => setForm({ ...form, weightPerUnitKg: e.target.value })}
                helperText="Actual physical weight of one unit, used to calculate international shipping cost."
                fullWidth
              />
            )}
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField label="Quantity" type="number" value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })} fullWidth />
              <TextField label="Unit label" value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })} sx={{ width: 160 }}
                helperText="Shown in stock counts, e.g. 'kg', 'piece', 'box'." />
            </Box>
            <TextField select label="Status" value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <MenuItem value={PRODUCT_STATUS.ACTIVE}>Active</MenuItem>
              <MenuItem value={PRODUCT_STATUS.UNLISTED}>Unlisted</MenuItem>
            </TextField>
            <TextField
              label="Warning (optional)"
              placeholder="e.g. Shelf life: 3 days, including travel."
              helperText="Shown to customers in red on the product card and detail page."
              value={form.warning}
              onChange={(e) => setForm({ ...form, warning: e.target.value })}
            />
            {editing && (
              <ProductImagesField
                images={form.images}
                onChange={(images) => setForm((f) => ({ ...f, images }))}
                storagePath={`products/${editing.storeId}`}
                onUploadingChange={setUploading}
                onError={setError}
              />
            )}
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={uploading}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add product</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Store" value={addForm.storeId}
              onChange={(e) => setAddForm({ ...addForm, storeId: e.target.value, categoryId: '' })}>
              {stores.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
            </TextField>
            <TextField label="Name" value={addForm.name}
              onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} />
            <TextField label="Description" multiline rows={2} value={addForm.description}
              onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} />
            <TextField
              select label="Category" value={addForm.categoryId} disabled={!addForm.storeId}
              helperText={addForm.storeId && categoryOptions(addForm.storeId, '').length === 0
                ? 'This store has no categories yet — add one from its Categories button first.' : ''}
              onChange={(e) => setAddForm({ ...addForm, categoryId: e.target.value })}
            >
              {categoryOptions(addForm.storeId, '').map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </TextField>
            <TextField select label="Sold by" value={addForm.unitType}
              onChange={(e) => setAddForm({ ...addForm, unitType: e.target.value })}>
              {UNIT_TYPES.map((u) => <MenuItem key={u.value} value={u.value}>{u.label}</MenuItem>)}
            </TextField>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label={`Seller price (${currencySymbol(currencyByStoreId[addForm.storeId])}/${unitTypeShortLabel(addForm.unitType)})`} type="number"
                value={addForm.price} onChange={(e) => setAddForm({ ...addForm, price: e.target.value })} fullWidth
              />
              <TextField
                label={`Platform margin (${currencySymbol(currencyByStoreId[addForm.storeId])}/${unitTypeShortLabel(addForm.unitType)})`} type="number"
                value={addForm.margin} onChange={(e) => setAddForm({ ...addForm, margin: e.target.value })} fullWidth
                helperText="Added to seller price; customers see the combined price only."
              />
            </Box>
            <TextField
              label={`Original / MRP price (${currencySymbol(currencyByStoreId[addForm.storeId])}/${unitTypeShortLabel(addForm.unitType)}, optional)`}
              type="number"
              value={addForm.compareAtPrice}
              onChange={(e) => setAddForm({ ...addForm, compareAtPrice: e.target.value })}
              helperText="Set higher than the customer price to show a % OFF badge and feature this item under Best Deals."
              fullWidth
            />
            {addForm.unitType !== 'weight' && !isUsGroceryStore(stores.find((s) => s.id === addForm.storeId)) && (
              <TextField
                label={`Shipping weight per ${unitTypeShortLabel(addForm.unitType)} (kg)`} type="number"
                value={addForm.weightPerUnitKg}
                onChange={(e) => setAddForm({ ...addForm, weightPerUnitKg: e.target.value })}
                helperText="Actual physical weight of one unit, used to calculate international shipping cost."
                fullWidth
              />
            )}
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField label="Quantity" type="number" value={addForm.quantity}
                onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })} fullWidth />
              <TextField label="Unit label" value={addForm.unit}
                onChange={(e) => setAddForm({ ...addForm, unit: e.target.value })} sx={{ width: 160 }}
                helperText="e.g. 'kg', 'piece', 'box'." />
            </Box>
            <TextField select label="Status" value={addForm.status}
              onChange={(e) => setAddForm({ ...addForm, status: e.target.value })}>
              <MenuItem value={PRODUCT_STATUS.ACTIVE}>Active</MenuItem>
              <MenuItem value={PRODUCT_STATUS.UNLISTED}>Unlisted</MenuItem>
            </TextField>
            <TextField
              label="Warning (optional)"
              placeholder="e.g. Shelf life: 3 days, including travel."
              helperText="Shown to customers in red on the product card and detail page."
              value={addForm.warning}
              onChange={(e) => setAddForm({ ...addForm, warning: e.target.value })}
            />
            <ProductImagesField
              images={addForm.images}
              onChange={(images) => setAddForm((f) => ({ ...f, images }))}
              storagePath={addForm.storeId ? `products/${addForm.storeId}` : null}
              disabledHint="Pick the store first to upload photos."
              onUploadingChange={setAddUploading}
              onError={setAddError}
            />
            {addError && <Alert severity="error">{addError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createProductDirect} disabled={addSaving || addUploading}>
            {addSaving ? 'Adding…' : 'Add product'}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
