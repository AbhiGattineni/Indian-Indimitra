// Admin Demand & Expansion Insights: surfaces every US ZIP/PIN code visitors
// entered (whether served or unserved), every product search query (alongside
// its ZIP code and result count), and unserved-area item wishlists.
import { useEffect, useMemo, useState } from 'react';
import {
  Box, Typography, Paper, Grid, Tabs, Tab, Table, TableHead, TableRow, TableCell,
  TableBody, TableContainer, TablePagination, Chip, TextField, MenuItem, Button, IconButton,
  CircularProgress, InputAdornment, Alert,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import DownloadIcon from '@mui/icons-material/Download';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';
import { listDemandLogs, deleteDemandLog, listStores } from '../../firebase/db';
import { STORE_STATUS, isUsGroceryStore } from '../../lib/constants';
import { getMatchingUsStoresForZip } from '../../lib/usGrocery';
import { formatIST } from '../../lib/datetime';
import { usePagination } from '../../hooks/usePagination';

function toMs(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  const d = ts instanceof Date ? ts : new Date(ts);
  return Number.isNaN(d.getTime()) ? 0 : d.getTime();
}

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StatCard({ icon: Icon, label, value, sub, color = 'primary.main' }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.25, height: '100%' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, mb: 1 }}>
        <Icon sx={{ color, fontSize: 22 }} />
        <Typography variant="body2" color="text.secondary" fontWeight={600}>{label}</Typography>
      </Box>
      <Typography variant="h4" fontWeight={700}>{value}</Typography>
      {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
    </Paper>
  );
}

export default function DemandInsights() {
  const [logs, setLogs] = useState([]);
  const [usStores, setUsStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('zips'); // 'zips' | 'searches' | 'raw'
  const [zipFilter, setZipFilter] = useState('all'); // 'all' | 'unserved' | 'served'
  const [searchFilter, setSearchFilter] = useState('all'); // 'all' | 'zero' | 'wishlist'
  const [queryText, setQueryText] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [l, stores] = await Promise.all([listDemandLogs(1000), listStores(STORE_STATUS.APPROVED)]);
      l.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
      setLogs(l);
      setUsStores(stores.filter(isUsGroceryStore));
    } catch (e) {
      setError(e.message || 'Could not load demand logs. Make sure updated firestore.rules are deployed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Aggregate by ZIP code across zip_check, wishlist_request, and product_search events.
  const zipRows = useMemo(() => {
    const map = new Map();
    for (const l of logs) {
      const z = String(l.zipCode || '').trim();
      if (!z) continue;
      if (!map.has(z)) {
        const liveMatches = getMatchingUsStoresForZip(usStores, z);
        map.set(z, {
          zipCode: z,
          checks: 0,
          searches: 0,
          terms: new Set(),
          liveStoreCount: liveMatches.length,
          liveStoreNames: liveMatches.map((s) => s.name),
          lastAt: l.createdAt,
        });
      }
      const row = map.get(z);
      if (l.type === 'zip_check') row.checks += 1;
      else row.searches += 1;
      if (l.query) row.terms.add(l.query);
      if (toMs(l.createdAt) > toMs(row.lastAt)) row.lastAt = l.createdAt;
    }
    return Array.from(map.values())
      .map((r) => ({ ...r, termsList: Array.from(r.terms) }))
      .sort((a, b) => (b.checks + b.searches) - (a.checks + a.searches) || toMs(b.lastAt) - toMs(a.lastAt));
  }, [logs, usStores]);

  // Aggregate by search/wishlist item term.
  const searchRows = useMemo(() => {
    const map = new Map();
    for (const l of logs) {
      if (l.type === 'zip_check' || !l.query) continue;
      const key = (l.queryLower || l.query.toLowerCase()).trim();
      if (!key) continue;
      if (!map.has(key)) {
        map.set(key, {
          key,
          displayQuery: l.query,
          count: 0,
          zeroResultHits: 0,
          wishlistHits: 0,
          zips: new Set(),
          stores: new Set(),
          lastAt: l.createdAt,
        });
      }
      const row = map.get(key);
      row.count += 1;
      if (l.type === 'wishlist_request') row.wishlistHits += 1;
      if (Number(l.matchedCount || 0) === 0) row.zeroResultHits += 1;
      if (l.zipCode) row.zips.add(l.zipCode);
      if (l.storeName) row.stores.add(l.storeName);
      if (toMs(l.createdAt) > toMs(row.lastAt)) row.lastAt = l.createdAt;
    }
    return Array.from(map.values())
      .map((r) => ({
        ...r,
        zipsList: Array.from(r.zips),
        storesList: Array.from(r.stores),
      }))
      .sort((a, b) => b.count - a.count || toMs(b.lastAt) - toMs(a.lastAt));
  }, [logs]);

  const stats = useMemo(() => {
    const zipChecks = logs.filter((l) => l.type === 'zip_check');
    const unservedZips = zipRows.filter((z) => z.liveStoreCount === 0);
    const productSearches = logs.filter((l) => l.type === 'product_search');
    const zeroResultSearches = productSearches.filter((l) => Number(l.matchedCount || 0) === 0);
    const wishlists = logs.filter((l) => l.type === 'wishlist_request');
    return {
      totalZipChecks: zipChecks.length,
      uniqueZips: zipRows.length,
      unservedUniqueZips: unservedZips.length,
      totalSearches: productSearches.length,
      zeroResultSearches: zeroResultSearches.length,
      wishlistRequests: wishlists.length,
    };
  }, [logs, zipRows]);

  const qLower = queryText.trim().toLowerCase();

  const filteredZipRows = zipRows.filter((r) => {
    if (zipFilter === 'unserved' && r.liveStoreCount > 0) return false;
    if (zipFilter === 'served' && r.liveStoreCount === 0) return false;
    if (!qLower) return true;
    return r.zipCode.toLowerCase().includes(qLower)
      || r.termsList.some((t) => t.toLowerCase().includes(qLower));
  });

  const filteredSearchRows = searchRows.filter((r) => {
    if (searchFilter === 'zero' && r.zeroResultHits === 0) return false;
    if (searchFilter === 'wishlist' && r.wishlistHits === 0) return false;
    if (!qLower) return true;
    return r.displayQuery.toLowerCase().includes(qLower)
      || r.zipsList.some((z) => z.toLowerCase().includes(qLower))
      || r.storesList.some((s) => s.toLowerCase().includes(qLower));
  });

  const filteredRaw = logs.filter((l) => {
    if (!qLower) return true;
    return String(l.zipCode || '').toLowerCase().includes(qLower)
      || String(l.query || '').toLowerCase().includes(qLower)
      || String(l.storeName || '').toLowerCase().includes(qLower)
      || String(l.customerEmail || '').toLowerCase().includes(qLower);
  });

  const zipPager = usePagination(filteredZipRows, {
    initialPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100],
    resetDeps: [zipFilter, qLower],
  });
  const searchPager = usePagination(filteredSearchRows, {
    initialPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100],
    resetDeps: [searchFilter, qLower],
  });
  const rawPager = usePagination(filteredRaw, {
    initialPageSize: 25,
    pageSizeOptions: [10, 25, 50, 100],
    resetDeps: [qLower],
  });

  const handleDelete = async (id) => {
    await deleteDemandLog(id);
    setLogs((prev) => prev.filter((x) => x.id !== id));
  };

  const hasLocalOnly = logs.some((l) => l.localFallback);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 6 }}><CircularProgress /></Box>;
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box>
          <Typography variant="h5">Demand &amp; Searches</Typography>
          <Typography variant="body2" color="text.secondary">
            Track entered US ZIP / PIN codes, unserved neighborhoods, and customer product searches for expansion planning.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={load}>Refresh</Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {hasLocalOnly && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Showing local browser test logs alongside Firestore. Deploy updated <code>firestore.rules</code> so live visitors&apos; ZIP checks and searches write directly to Firestore.
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={LocationOnOutlinedIcon}
            label="ZIP / PIN Checks"
            value={stats.totalZipChecks}
            sub={`${stats.uniqueZips} unique ZIP codes`}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={WarningAmberIcon}
            color="warning.main"
            label="Unserved ZIP Codes"
            value={stats.unservedUniqueZips}
            sub="High-priority expansion areas"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={SearchIcon}
            color="info.main"
            label="Product Searches"
            value={stats.totalSearches}
            sub={`${stats.zeroResultSearches} with 0 matching products`}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            icon={PlaylistAddCheckIcon}
            color="success.main"
            label="Unserved-ZIP Item Requests"
            value={stats.wishlistRequests}
            sub="Items requested in unserved ZIPs"
          />
        </Grid>
      </Grid>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tab value="zips" label={`ZIP Codes (${zipRows.length})`} />
        <Tab value="searches" label={`Searched & Requested Items (${searchRows.length})`} />
        <Tab value="raw" label={`Activity Log (${logs.length})`} />
      </Tabs>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Filter by ZIP, item, store, or email..."
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            sx={{ minWidth: 260 }}
            InputProps={{
              startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            }}
          />
          {tab === 'zips' && (
            <TextField
              select size="small" label="Coverage" value={zipFilter}
              onChange={(e) => setZipFilter(e.target.value)} sx={{ minWidth: 170 }}
            >
              <MenuItem value="all">All ZIP codes</MenuItem>
              <MenuItem value="unserved">Unserved only</MenuItem>
              <MenuItem value="served">Served only</MenuItem>
            </TextField>
          )}
          {tab === 'searches' && (
            <TextField
              select size="small" label="Filter" value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)} sx={{ minWidth: 200 }}
            >
              <MenuItem value="all">All searches &amp; requests</MenuItem>
              <MenuItem value="zero">0-result searches (missing stock)</MenuItem>
              <MenuItem value="wishlist">Unserved-ZIP requests only</MenuItem>
            </TextField>
          )}
        </Box>

        {tab === 'zips' && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<DownloadIcon />}
            disabled={filteredZipRows.length === 0}
            onClick={() => downloadCsv(
              'indimitra-zip-demand.csv',
              ['ZIP Code', 'Current Status', 'Serving Stores', 'ZIP Checks', 'Item Searches/Requests', 'Requested/Searched Items', 'Last Activity'],
              filteredZipRows.map((r) => [
                r.zipCode,
                r.liveStoreCount > 0 ? 'Served' : 'Unserved',
                r.liveStoreNames.join('; '),
                r.checks,
                r.searches,
                r.termsList.join('; '),
                formatIST(r.lastAt),
              ])
            )}
          >
            Export CSV
          </Button>
        )}

        {tab === 'searches' && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<DownloadIcon />}
            disabled={filteredSearchRows.length === 0}
            onClick={() => downloadCsv(
              'indimitra-item-searches.csv',
              ['Search / Item', 'Total Count', 'Zero-Result Hits', 'Unserved-ZIP Requests', 'ZIP Codes', 'Stores', 'Last Seen'],
              filteredSearchRows.map((r) => [
                r.displayQuery,
                r.count,
                r.zeroResultHits,
                r.wishlistHits,
                r.zipsList.join('; '),
                r.storesList.join('; '),
                formatIST(r.lastAt),
              ])
            )}
          >
            Export CSV
          </Button>
        )}
      </Box>

      {tab === 'zips' && (
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>ZIP / PIN Code</TableCell>
                  <TableCell>Current Coverage</TableCell>
                  <TableCell align="right">ZIP Checks</TableCell>
                  <TableCell align="right">Searches w/ ZIP</TableCell>
                  <TableCell>Items Searched / Requested from this ZIP</TableCell>
                  <TableCell>Last Activity</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredZipRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No ZIP code checks recorded yet.
                    </TableCell>
                  </TableRow>
                ) : zipPager.pagedItems.map((r) => (
                  <TableRow key={r.zipCode} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{r.zipCode}</TableCell>
                    <TableCell>
                      {r.liveStoreCount > 0 ? (
                        <Chip
                          size="small"
                          color="success"
                          label={`Served (${r.liveStoreCount} ${r.liveStoreCount === 1 ? 'store' : 'stores'})`}
                          title={r.liveStoreNames.join(', ')}
                        />
                      ) : (
                        <Chip size="small" color="warning" label="Unserved — Expansion Lead" />
                      )}
                    </TableCell>
                    <TableCell align="right">{r.checks}</TableCell>
                    <TableCell align="right">{r.searches}</TableCell>
                    <TableCell sx={{ maxWidth: 360 }}>
                      {r.termsList.length === 0 ? '—' : r.termsList.slice(0, 8).join(', ')}
                      {r.termsList.length > 8 ? ` (+${r.termsList.length - 8} more)` : ''}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatIST(r.lastAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {filteredZipRows.length > 0 && <TablePagination {...zipPager.tablePaginationProps} />}
        </Paper>
      )}

      {tab === 'searches' && (
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Searched / Requested Item</TableCell>
                  <TableCell align="right">Total Searches</TableCell>
                  <TableCell align="right">0-Result Hits</TableCell>
                  <TableCell>ZIP Codes</TableCell>
                  <TableCell>Stores</TableCell>
                  <TableCell>Last Seen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredSearchRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No product searches or item requests recorded yet.
                    </TableCell>
                  </TableRow>
                ) : searchPager.pagedItems.map((r) => (
                  <TableRow key={r.key} hover>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {r.displayQuery}
                      {r.wishlistHits > 0 && (
                        <Chip size="small" color="warning" variant="outlined" label="Unserved-ZIP Request" sx={{ ml: 1, height: 20, fontSize: '0.7rem' }} />
                      )}
                    </TableCell>
                    <TableCell align="right">{r.count}</TableCell>
                    <TableCell align="right">
                      {r.zeroResultHits > 0
                        ? <Chip size="small" color="error" variant="outlined" label={r.zeroResultHits} />
                        : '0'}
                    </TableCell>
                    <TableCell>{r.zipsList.length ? r.zipsList.join(', ') : '—'}</TableCell>
                    <TableCell>{r.storesList.length ? r.storesList.join(', ') : 'Unserved ZIP'}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatIST(r.lastAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {filteredSearchRows.length > 0 && <TablePagination {...searchPager.tablePaginationProps} />}
        </Paper>
      )}

      {tab === 'raw' && (
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Time</TableCell>
                  <TableCell>Event</TableCell>
                  <TableCell>ZIP Code</TableCell>
                  <TableCell>Search / Item</TableCell>
                  <TableCell>Store</TableCell>
                  <TableCell align="right">Matches</TableCell>
                  <TableCell>Visitor</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredRaw.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No events recorded yet.
                    </TableCell>
                  </TableRow>
                ) : rawPager.pagedItems.map((l) => (
                  <TableRow key={l.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatIST(l.createdAt)}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        variant="outlined"
                        color={l.type === 'wishlist_request' ? 'warning' : l.type === 'zip_check' ? 'info' : 'default'}
                        label={l.type === 'wishlist_request' ? 'Unserved Wishlist' : l.type === 'zip_check' ? 'ZIP Check' : 'Product Search'}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{l.zipCode || '—'}</TableCell>
                    <TableCell>{l.query || '—'}</TableCell>
                    <TableCell>{l.storeName || '—'}</TableCell>
                    <TableCell align="right">{l.matchedCount ?? 0}</TableCell>
                    <TableCell>{l.customerEmail || 'Guest'}</TableCell>
                    <TableCell align="right">
                      <IconButton size="small" onClick={() => handleDelete(l.id)} title="Delete log">
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {filteredRaw.length > 0 && <TablePagination {...rawPager.tablePaginationProps} />}
        </Paper>
      )}
    </Box>
  );
}
