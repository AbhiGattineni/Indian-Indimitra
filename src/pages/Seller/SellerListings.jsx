import { useEffect, useState } from 'react';
import {
  Box, Typography, Button, Table, TableBody, TableCell, TableHead, TableRow, IconButton, TableContainer,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField, MenuItem, Stack, Chip,
  CircularProgress, Alert, InputAdornment, TablePagination,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import ImageNotSupportedOutlinedIcon from '@mui/icons-material/ImageNotSupportedOutlined';
import { useAuthStore } from '../../store/useAuthStore';
import {
  getStoreByOwner, listProductsByStore, listCategoriesByStore,
  createProduct, updateProduct, deleteProduct,
} from '../../firebase/db';
import ProductImagesField from '../../components/ProductImagesField';
import { productImages, imageFields } from '../../lib/productImages';
import StaffProductGrid, { ProductViewToggle, useProductViewMode } from '../../components/StaffProductGrid';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';
import { formatMoney, effectiveMargin } from '../../lib/calculations';
import {
  PRODUCT_STATUS, UNIT_TYPES, unitTypeShortLabel, isUsGroceryStore, storeCurrency, currencySymbol,
} from '../../lib/constants';

const EMPTY = {
  name: '', description: '', categoryId: '', unitType: 'weight', price: 0, margin: 0,
  compareAtPrice: '',
  weightPerUnitKg: '', quantity: 0, unit: 'unit', images: [],
  status: PRODUCT_STATUS.ACTIVE, warning: '',
};

// storeOverride lets an FDM (or admin) manage a specific assigned store's
// listings; sellers leave it undefined and their own store is looked up.
export default function SellerListings({ storeOverride }) {
  const { user } = useAuthStore();
  const [store, setStore] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useProductViewMode();
  const [search, setSearch] = useState('');

  const load = async (s) => {
    const st = s || storeOverride || (await getStoreByOwner(user.uid));
    setStore(st);
    const [p, c] = await Promise.all([listProductsByStore(st.id), listCategoriesByStore(st.id)]);
    setProducts(p);
    setCategories(c);
    setLoading(false);
  };
  useEffect(() => { if (user) load(storeOverride); }, [user, storeOverride?.id]);

  // Only this store's own enabled categories are offered -- plus, when
  // editing, whatever category the product is already set to (even if since
  // disabled, or a pre-per-store-categories legacy one), so the field
  // doesn't just go blank for existing data.
  const categoryOptions = (currentId) => {
    const opts = categories.filter((c) => c.enabled !== false);
    if (currentId && !opts.some((c) => c.id === currentId)) {
      const current = categories.find((c) => c.id === currentId);
      if (current) opts.push(current);
    }
    return opts;
  };

  const openNew = () => { setEditing(null); setForm(EMPTY); setError(''); setOpen(true); };
  const openEdit = (p) => {
    setEditing(p);
    setForm({
      ...EMPTY,
      ...p,
      margin: effectiveMargin(p),
      compareAtPrice: p.compareAtPrice || '',
      images: productImages(p),
    });
    setError('');
    setOpen(true);
  };

  const save = async () => {
    if (!form.name || !form.categoryId) { setError('Name and category are required.'); return; }
    if (!isUsGroceryStore(store) && form.unitType !== 'weight' && !(Number(form.weightPerUnitKg) > 0)) {
      setError(`Shipping weight per ${unitTypeShortLabel(form.unitType)} is required for a ${form.unitType} product.`);
      return;
    }
    const payload = {
      storeId: store.id,
      name: form.name, description: form.description, categoryId: form.categoryId,
      unitType: form.unitType, price: Number(form.price) || 0, margin: Number(form.margin) || 0,
      compareAtPrice: Number(form.compareAtPrice) || 0,
      weightPerUnitKg: form.unitType === 'weight' ? 0 : Number(form.weightPerUnitKg) || 0,
      quantity: Number(form.quantity) || 0,
      unit: form.unit, ...imageFields(form.images), status: form.status, warning: form.warning,
    };
    try {
      // ownerUid is the store owner's, set once on create -- an FDM or admin
      // editing through this screen must not take over the product.
      if (editing) await updateProduct(editing.id, payload);
      else await createProduct({ ...payload, ownerUid: store.ownerUid || user.uid });
      setOpen(false);
      load(store);
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this listing?')) return;
    await deleteProduct(id);
    load(store);
  };

  const filtered = products.filter((p) => p.name?.toLowerCase().includes(search.toLowerCase()));
  const pager = usePagination(filtered, {
    initialPageSize: 24,
    pageSizeOptions: [12, 24, 48, 96],
    resetDeps: [search, storeOverride?.id],
  });

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  const cur = storeCurrency(store);
  const sym = currencySymbol(cur);

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5">My listings</Typography>
        <Button variant="contained" onClick={openNew}>Add listing</Button>
      </Box>

      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', mb: 2 }}>
      <TextField
        placeholder="Search products"
        size="small"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ minWidth: 260 }}
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> }}
      />
      <ProductViewToggle value={view} onChange={setView} />
      </Box>

      {view === 'grid' ? (
        <>
          <StaffProductGrid products={pager.pagedItems} onEdit={openEdit} onDelete={remove} currencyByStoreId={store ? { [store.id]: cur } : undefined} />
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
                  <TableCell>Name</TableCell>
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
                      {/* Thumbnail so similar-named products are easy to tell
                          apart without opening each one. */}
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box
                          onClick={() => openEdit(p)}
                          title={p.imageUrl ? 'Edit product' : 'No image yet — click to add one'}
                          sx={{
                            width: 56, height: 56, flexShrink: 0, borderRadius: 1.5, overflow: 'hidden', cursor: 'pointer',
                            bgcolor: 'grey.100', border: '1px solid', borderColor: 'divider',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}
                        >
                          {p.imageUrl ? (
                            <Box
                              component="img" src={p.imageUrl} alt={p.name} loading="lazy"
                              sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <ImageNotSupportedOutlinedIcon sx={{ color: 'text.disabled' }} />
                          )}
                        </Box>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>{p.name}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right">{formatMoney(p.price, cur)}/{unitTypeShortLabel(p.unitType)}</TableCell>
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
        <DialogTitle>{editing ? 'Edit listing' : 'Add listing'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <TextField label="Description" multiline rows={2} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <TextField select label="Category" value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              {categoryOptions(form.categoryId).map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
            </TextField>
            <TextField select label="Sold by" value={form.unitType}
              onChange={(e) => setForm({ ...form, unitType: e.target.value })}>
              {UNIT_TYPES.map((u) => <MenuItem key={u.value} value={u.value}>{u.label}</MenuItem>)}
            </TextField>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label={`Seller price (${sym}/${unitTypeShortLabel(form.unitType)})`} type="number"
                value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} fullWidth
              />
              <TextField
                label={`Platform margin (${sym}/${unitTypeShortLabel(form.unitType)})`} type="number"
                value={form.margin} onChange={(e) => setForm({ ...form, margin: e.target.value })} fullWidth
                helperText="Added to the seller price; customers see the combined price only."
              />
            </Box>
            <TextField
              label={`Original / MRP price — optional (${sym}/${unitTypeShortLabel(form.unitType)})`}
              type="number"
              value={form.compareAtPrice}
              onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
              helperText="Set higher than the final customer price to display a % OFF badge and feature in Best Deals."
              fullWidth
            />
            {form.unitType !== 'weight' && !isUsGroceryStore(store) && (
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
            <ProductImagesField
              images={form.images}
              onChange={(images) => setForm((f) => ({ ...f, images }))}
              storagePath={`products/${store.id}`}
              onUploadingChange={setUploading}
              onError={setError}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={uploading}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
