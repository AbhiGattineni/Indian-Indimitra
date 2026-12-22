import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Grid, Card, CardContent, CardActionArea, Typography, Box, TextField, Rating, Alert,
  Skeleton, InputAdornment, IconButton, Button,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import { HERITAGE as H } from '../../theme';
import {
  listCategoriesByStore, listProductsByStore, listReviewsByStore, logDemandEvent,
} from '../../firebase/db';
import { formatMoney, customerPrice } from '../../lib/calculations';
import { placeholderImage } from '../../lib/placeholder';
import { productImages } from '../../lib/productImages';
import {
  PRODUCT_STATUS, ROLES, isUsGroceryStore, storeCurrency, storeTypeOf,
} from '../../lib/constants';
import { storeServesZip } from '../../lib/usGrocery';
import { ratingsByProduct } from '../../lib/reviews';
import { useStoreSelection } from '../../store/useStoreSelection';
import { useAuthStore } from '../../store/useAuthStore';
import { storePath, findStoreByKey } from '../../lib/storeLinks';
import StoreImageSlider from '../../components/StoreImageSlider';
import ProductModal from '../../components/ProductModal';
import ListPagination from '../../components/ListPagination';
import { usePagination } from '../../hooks/usePagination';

export default function Browse() {
  const {
    selectedStore, stores, ensureStores, loaded, openSwitcher, switcherOpen, setStore, usZipCode,
  } = useStoreSelection();
  const { user, profile } = useAuthStore();
  const { storeId } = useParams(); // set on /store/:storeId, absent on '/'
  const navigate = useNavigate();
  const [linkNotFound, setLinkNotFound] = useState(false);
  const linked = storeId ? findStoreByKey(stores, storeId) : null;
  const usZipBlocked = Boolean(linked && isUsGroceryStore(linked) && !storeServesZip(linked, usZipCode));
  const store = (storeId && (selectedStore?.id !== linked?.id || usZipBlocked)) ? null : selectedStore;
  const currency = storeCurrency(store);
  const [products, setProducts] = useState([]);
  const [ratings, setRatings] = useState({});
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  // Selected category ids; empty means all categories.
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const promptedRef = useRef(false);
  const lastLoggedSearchRef = useRef('');
  const catalogTopRef = useRef(null);

  useEffect(() => { ensureStores(); }, [ensureStores]);

  // Two ways in:
  // - /store/:storeId (a store's shareable link, or picked from the picker):
  //   open that store directly — EXCEPT for US Grocery stores when the visitor
  //   hasn't verified a serviceable US ZIP code yet, in which case we prompt
  //   them in the modal right away before allowing shopping/ordering.
  // - '/' (landing): show the two-box store picker right away.
  useEffect(() => {
    if (!loaded || !storeId) return;
    const isStaff = profile?.role === ROLES.ADMIN || profile?.role === ROLES.FDM;
    const found = findStoreByKey(stores, storeId);
    const target = found && (isStaff || !found.internal) ? found : null;
    if (target) {
      setLinkNotFound(false);
      if (isUsGroceryStore(target) && !storeServesZip(target, usZipCode)) {
        if (!switcherOpen) openSwitcher(true, { view: 'us', pendingStore: target });
        return;
      }
      if (target.id !== selectedStore?.id) setStore(target);
    } else {
      setLinkNotFound(true);
      openSwitcher(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, storeId, stores, profile?.role, usZipCode]);

  useEffect(() => {
    if (!loaded || storeId) return;
    if (!promptedRef.current) {
      promptedRef.current = true;
      openSwitcher(!selectedStore);
    } else if (!switcherOpen && selectedStore) {
      navigate(storePath(selectedStore), { replace: true });
    }
  }, [loaded, storeId, selectedStore, switcherOpen, openSwitcher, navigate]);

  // Categories are each store's own -- reload whenever the store changes,
  // and drop any category filter that no longer applies to it.
  useEffect(() => {
    setSelectedCategories([]);
    if (!store) { setCategories([]); return; }
    listCategoriesByStore(store.id)
      .then((c) => setCategories(c.filter((x) => x.enabled !== false)))
      .catch(() => setCategories([]));
  }, [store?.id]);

  // Load the selected store's active products (+ ratings, for the small
  // per-card badge) whenever the store changes.
  useEffect(() => {
    if (!loaded) return;
    if (!store) { setProducts([]); setRatings({}); setLoading(false); return; }
    setLoading(true);
    Promise.all([listProductsByStore(store.id), listReviewsByStore(store.id)])
      .then(([p, reviews]) => {
        setProducts(p.filter((x) => x.status === PRODUCT_STATUS.ACTIVE));
        setRatings(ratingsByProduct(reviews));
      })
      .catch((e) => console.error('Failed to load products', e))
      .finally(() => setLoading(false));
  }, [store?.id, loaded]);

  const filtered = products.filter((p) => {
    const matchName = p.name?.toLowerCase().includes(search.toLowerCase());
    const matchCat = selectedCategories.length === 0 || selectedCategories.includes(p.categoryId);
    return matchName && matchCat;
  });
  const selectedCatsKey = selectedCategories.join(',');
  const pager = usePagination(filtered, {
    initialPageSize: 24,
    resetDeps: [search, selectedCatsKey, store?.id],
  });

  // Save customer search queries alongside their entered US ZIP code (if any)
  // and result count so Admin can track unmet item demand by area/store.
  const recordSearchNow = (rawQuery) => {
    const q = String(rawQuery ?? '').trim();
    if (q.length < 2 || loading || !store) return;
    const key = `${store.id}|${usZipCode || ''}|${q.toLowerCase()}`;
    if (lastLoggedSearchRef.current === key) return;
    lastLoggedSearchRef.current = key;
    const matchCount = products.filter((p) => p.name?.toLowerCase().includes(q.toLowerCase())).length;
    logDemandEvent({
      type: 'product_search',
      zipCode: usZipCode || '',
      query: q,
      storeId: store.id,
      storeName: store.name || '',
      storeType: storeTypeOf(store),
      deliverable: true,
      matchedCount: matchCount,
      customerUid: user?.uid || '',
      customerEmail: user?.email || '',
    });
  };

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2 || loading || !store) return undefined;
    const timer = setTimeout(() => recordSearchNow(q), 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, loading, store?.id, usZipCode]);

  const categoryName = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const filtersActive = !!search || selectedCategories.length > 0;
  const toggleCategory = (id) => setSelectedCategories((cur) => (
    cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
  ));
  const clearFilters = () => { setSearch(''); setSelectedCategories([]); };
  const sectionTitle = selectedCategories.length === 1
    ? (categoryName[selectedCategories[0]] || 'Our Curated Collection')
    : 'Our Curated Collection';

  return (
    <Box>
      {linkNotFound && (
        <Alert severity="info" sx={{ mb: 2 }}>
          That store link isn't available. Pick a store to continue.
        </Alert>
      )}
      {(!loading || store) && (
        <StoreImageSlider
          images={store?.images || []}
          storeName={store?.name}
          storeAddress={store?.pickupAddress}
          storeDescription={store?.description}
        />
      )}

      {/* Section header */}
      <Box ref={catalogTopRef} sx={{ textAlign: { xs: 'left', sm: 'center' }, mb: { xs: 2.5, sm: 3.5 }, scrollMarginTop: 84 }}>
        <Typography variant="overline">Explore the collection</Typography>
        <Typography variant="h4" component="h2" sx={{ fontSize: { xs: '1.7rem', sm: '2.2rem' }, mt: 0.25 }}>
          {sectionTitle}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: { xs: 'flex-start', sm: 'center' }, gap: 1, mt: 1.25 }}>
          <Box sx={{ width: 36, height: '1px', bgcolor: H.brass.main }} />
          <Box component="span" sx={{ color: H.brass.main, fontSize: '0.55rem' }}>◆</Box>
          <Box sx={{ width: 36, height: '1px', bgcolor: H.brass.main }} />
        </Box>
        {!loading && store && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontVariantNumeric: 'tabular-nums' }}>
            {pager.pageCount > 1
              ? `Showing ${pager.startIndex + 1}–${pager.endIndex} of ${pager.total} products`
              : `Showing ${filtered.length} ${filtered.length === 1 ? 'product' : 'products'}`}
          </Typography>
        )}
      </Box>

      {/* Search + category pills */}
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 1.5, alignItems: { md: 'center' }, mb: { xs: 2.5, sm: 3.5 } }}>
        <TextField
          size="small"
          placeholder="Search products..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') recordSearchNow(search);
          }}
          onBlur={() => recordSearchNow(search)}
          sx={{ width: { xs: '100%', md: 320 }, flexShrink: 0 }}
          InputProps={{
            startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: H.umber }} fontSize="small" /></InputAdornment>,
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => setSearch('')}><CloseIcon fontSize="small" /></IconButton>
              </InputAdornment>
            ) : null,
          }}
        />
        {categories.length > 0 && (
          <Box
            role="group" aria-label="Filter by category"
            sx={{
              display: 'flex', gap: 1, overflowX: 'auto', pb: 0.5, minWidth: 0,
              scrollbarWidth: 'thin', '&::-webkit-scrollbar': { height: 4 },
              '&::-webkit-scrollbar-thumb': { bgcolor: H.hairline, borderRadius: 2 },
            }}
          >
            {[{ id: '', name: 'All Products' }, ...categories].map((c) => {
              const active = c.id === '' ? selectedCategories.length === 0 : selectedCategories.includes(c.id);
              return (
                <Box
                  key={c.id || 'all'}
                  component="button"
                  type="button"
                  aria-pressed={active}
                  onClick={() => (c.id === '' ? setSelectedCategories([]) : toggleCategory(c.id))}
                  sx={{
                    flexShrink: 0, cursor: 'pointer', font: 'inherit', fontSize: '0.86rem', fontWeight: 600,
                    px: 2, py: 0.85, borderRadius: 9999, whiteSpace: 'nowrap',
                    border: '1px solid', transition: 'all .2s ease',
                    borderColor: active ? H.terracotta.main : H.inputBorder,
                    bgcolor: active ? H.terracotta.main : H.cream,
                    color: active ? H.cream : H.ink,
                    '&:hover': { borderColor: active ? H.terracotta.dark : H.brass.main, bgcolor: active ? H.terracotta.dark : H.cream },
                    '&:focus-visible': { outline: `2px solid ${H.brass.main}`, outlineOffset: 2 },
                  }}
                >
                  {c.name}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      {loading ? (
        <Grid container spacing={{ xs: 1.5, sm: 2.5, md: 3 }}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Grid item xs={6} sm={4} md={3} key={i}>
              <Card>
                <Skeleton variant="rectangular" sx={{ width: '100%', aspectRatio: '4 / 3', height: 'auto' }} />
                <CardContent>
                  <Skeleton width="40%" height={14} />
                  <Skeleton width="90%" height={22} />
                  <Skeleton width="60%" height={22} />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1.5 }}>
                    <Skeleton width="35%" height={28} /><Skeleton variant="rounded" width={60} height={30} />
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : filtered.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: { xs: 6, sm: 8 }, px: 2, border: `1px dashed ${H.inputBorder}`, borderRadius: 2.5, bgcolor: H.cream }}>
          <Typography variant="h6" component="p" sx={{ mb: 1 }}>
            {store ? 'No products found' : 'Choose a store to start'}
          </Typography>
          <Typography color="text.secondary" sx={{ mb: filtersActive ? 2.5 : 0 }}>
            {store
              ? (filtersActive ? 'Nothing matches your search or filters.' : 'This store has no products listed yet — check back soon.')
              : 'Pick a store to see its products.'}
          </Typography>
          {filtersActive && <Button variant="outlined" color="primary" onClick={clearFilters}>Clear filters</Button>}
          {!store && <Button variant="contained" onClick={() => openSwitcher(false)} sx={{ mt: 2 }}>Choose a store</Button>}
        </Box>
      ) : (
        <>
          <Grid container spacing={{ xs: 1.5, sm: 2.5, md: 3 }}>
            {pager.pagedItems.map((p) => (
              <Grid item xs={6} sm={4} md={3} key={p.id}>
                <ProductCard
                  product={p}
                  currency={currency}
                  categoryName={categoryName[p.categoryId]}
                  rating={ratings[p.id]}
                  onOpen={() => setSelectedProduct(p)}
                />
              </Grid>
            ))}
          </Grid>
          <ListPagination
            page={pager.page}
            pageCount={pager.pageCount}
            total={pager.total}
            startIndex={pager.startIndex}
            endIndex={pager.endIndex}
            onPageChange={pager.setPage}
            label="products"
            scrollTargetRef={catalogTopRef}
          />
        </>
      )}

      <ProductModal
        open={!!selectedProduct}
        product={selectedProduct}
        storeId={store?.id}
        storeName={store?.name}
        currency={currency}
        onClose={() => setSelectedProduct(null)}
      />
    </Box>
  );
}

// Boutique product card: framed photo on a sand mat (gentle zoom on hover),
// category caption, 2-line serif title, brass rating, warning note, and a
// price + "Add" row pinned to the bottom so every card in a row lines up.
function ProductCard({ product: p, currency = 'INR', categoryName, rating, onOpen }) {
  const photos = productImages(p).length;
  const soldOut = !p.quantity;
  return (
    <Card
      sx={{
        height: '100%', display: 'flex', flexDirection: 'column',
        '&:hover': { borderColor: H.brass.main, boxShadow: H.cardHoverShadow, transform: 'translateY(-2px)' },
        '&:hover .pc-img': { transform: 'scale(1.04)' },
        '&:hover .pc-add': { bgcolor: H.terracotta.main, color: H.cream, borderColor: H.terracotta.main },
      }}
    >
      <CardActionArea onClick={onOpen} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}>
        <Box sx={{ position: 'relative', aspectRatio: '4 / 3', bgcolor: H.sand, overflow: 'hidden' }}>
          <Box
            component="img"
            className="pc-img"
            src={p.imageUrl || placeholderImage(p.name)}
            alt={p.name}
            loading="lazy"
            sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)', opacity: soldOut ? 0.6 : 1 }}
          />
          <Box sx={{ position: 'absolute', top: 8, left: 8, display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
            {soldOut && (
              <Box sx={{ px: 1, py: 0.25, borderRadius: 1, bgcolor: H.cream, border: `1px solid ${H.hairline}`, fontSize: '0.7rem', fontWeight: 700, color: H.umber, letterSpacing: '0.04em' }}>
                SOLD OUT
              </Box>
            )}
          </Box>
          {photos > 1 && (
            <Box
              sx={{
                position: 'absolute', bottom: 8, right: 8, display: 'flex', alignItems: 'center', gap: 0.5,
                px: 0.9, py: 0.3, borderRadius: 9999, bgcolor: 'rgba(30, 21, 17, 0.72)', color: H.cream,
              }}
            >
              <PhotoLibraryIcon sx={{ fontSize: 13 }} />
              <Typography variant="caption" sx={{ lineHeight: 1, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{photos}</Typography>
            </Box>
          )}
        </Box>

        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: 0 } }}>
          {categoryName && (
            <Typography sx={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: H.brass.dark, mb: 0.5 }} noWrap>
              {categoryName}
            </Typography>
          )}
          <Typography
            component="h3"
            sx={{
              fontFamily: "'Playfair Display', Georgia, serif", fontWeight: 600, fontSize: { xs: '0.98rem', sm: '1.08rem' },
              lineHeight: 1.3, color: H.ink, minHeight: '2.6em',
              display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
            }}
          >
            {p.name}
          </Typography>
          {rating && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5 }}>
              <Rating value={rating.avg} precision={0.1} readOnly size="small" />
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>({rating.count})</Typography>
            </Box>
          )}
          {p.warning && (
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, mt: 0.75 }}>
              <WarningAmberIcon sx={{ fontSize: 14, color: 'error.main', mt: '2px' }} />
              <Typography variant="caption" sx={{ color: 'error.dark', fontWeight: 600, lineHeight: 1.35 }}>{p.warning}</Typography>
            </Box>
          )}
        </CardContent>
      </CardActionArea>

      <Box
        sx={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1,
          mx: { xs: 1.5, sm: 2 }, py: 1.25, mt: 'auto', borderTop: `1px solid ${H.softRule}`,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700, color: H.ink, fontVariantNumeric: 'tabular-nums', fontSize: { xs: '0.92rem', sm: '1.05rem' }, lineHeight: 1.2 }}>
            {formatMoney(customerPrice(p), currency)}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>/ {p.unit}</Typography>
        </Box>
        <Button
          className="pc-add"
          size="small"
          variant="outlined"
          onClick={onOpen}
          startIcon={soldOut ? null : <AddIcon sx={{ fontSize: '1rem !important' }} />}
          sx={{
            flexShrink: 0, borderColor: H.terracotta.main, color: H.terracotta.main, px: { xs: 0.9, sm: 1.5 }, minWidth: 0,
            '& .MuiButton-startIcon': { mr: { xs: 0.4, sm: 0.75 } },
            transition: 'all .25s ease',
          }}
        >
          {soldOut ? 'View' : 'Add'}
        </Button>
      </Box>
    </Card>
  );
}
