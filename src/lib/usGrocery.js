// Helpers for US Grocery Delivery stores: 5-digit US ZIP code validation,
// serviceable ZIP list parsing (including optional ranges like 75033-75036),
// delivery eligibility checks, and nearest-first / admin-priority store sorting.
import { isUsGroceryStore } from './constants';

// Extracts a valid 5-digit US ZIP from "75035" or "75035-1234"; returns '' otherwise.
export function normalizeUsZip(raw) {
  const s = String(raw ?? '').trim();
  const m = s.match(/^(\d{5})(?:-\d{4})?$/);
  return m ? m[1] : '';
}

export function isValidUsZip(raw) {
  return Boolean(normalizeUsZip(raw));
}

// Parses admin-entered serviceable ZIP codes (comma, space, or newline separated;
// also expands compact ranges like "75033-75036" up to 200 codes per range).
export function parseServiceableZips(input) {
  if (Array.isArray(input)) {
    return Array.from(new Set(input.map(normalizeUsZip).filter(Boolean))).sort();
  }
  const tokens = String(input ?? '')
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const out = new Set();
  for (const tok of tokens) {
    const range = tok.match(/^(\d{5})-(\d{5})$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (end >= start && end - start <= 200) {
        for (let z = start; z <= end; z += 1) {
          out.add(String(z).padStart(5, '0'));
        }
        continue;
      }
    }
    const single = normalizeUsZip(tok);
    if (single) out.add(single);
  }
  return Array.from(out).sort();
}

export function formatServiceableZips(zips = []) {
  return Array.isArray(zips) ? zips.join(', ') : '';
}

export function storeServesZip(store, zip) {
  if (!store || !isUsGroceryStore(store)) return false;
  const z = normalizeUsZip(zip);
  if (!z) return false;
  const list = Array.isArray(store.serviceableZips)
    ? store.serviceableZips
    : parseServiceableZips(store.serviceableZips);
  return list.includes(z);
}

// Numerical / regional proximity score between two 5-digit US ZIP codes:
// 0 = exact same base ZIP, <1000 = same 3-digit SCF metro area, otherwise |a - b|.
function zipDistanceScore(baseZip, targetZip) {
  const b = normalizeUsZip(baseZip);
  const t = normalizeUsZip(targetZip);
  if (!b || !t) return Number.MAX_SAFE_INTEGER;
  if (b === t) return 0;
  const diff = Math.abs(Number(b) - Number(t));
  // Same 3-digit postal sectional center facility (same metro area) sorts ahead.
  return b.slice(0, 3) === t.slice(0, 3) ? diff : 1000 + diff;
}

function storePriority(store) {
  const n = Number(store?.sortPriority);
  return store?.sortPriority !== '' && store?.sortPriority != null && Number.isFinite(n) ? n : 100;
}

// Filters to US Grocery stores serving `zip`, sorted by:
// 1. Admin sortPriority (lower number first; default 100 so equal-priority stores sort by proximity)
// 2. Nearest baseZip to customer's ZIP (exact match -> same 3-digit metro -> numeric proximity)
// 3. Store name alphabetically
export function getMatchingUsStoresForZip(stores = [], zip) {
  const z = normalizeUsZip(zip);
  if (!z) return [];
  return stores
    .filter((s) => storeServesZip(s, z))
    .slice()
    .sort((a, b) => {
      const pa = storePriority(a);
      const pb = storePriority(b);
      if (pa !== pb) return pa - pb;
      const da = zipDistanceScore(a.baseZip, z);
      const db = zipDistanceScore(b.baseZip, z);
      if (da !== db) return da - db;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
}
