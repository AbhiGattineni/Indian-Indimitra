// Which business the customer is currently shopping. Multi-store: the navbar
// switcher and Browse both read from here. Selection persists across reloads.
import { create } from 'zustand';
import { listStores } from '../firebase/db';
import { STORE_STATUS, isUsGroceryStore, isStoreListed } from '../lib/constants';
import { normalizeUsZip, storeServesZip } from '../lib/usGrocery';
import { useCartStore } from './useCartStore';

const LS_KEY = 'selectedStoreId';
const LS_ZIP_KEY = 'indimitraUsZip';

function readSavedZip() {
  try { return normalizeUsZip(localStorage.getItem(LS_ZIP_KEY)); } catch { return ''; }
}

export const useStoreSelection = create((set, get) => ({
  selectedStore: null,
  stores: [],
  loading: false,
  loaded: false,

  // Verified 5-digit US ZIP code for US Grocery Delivery stores.
  usZipCode: readSavedZip(),

  // Shared store-switcher modal state, so any page (not just the navbar) can
  // open it -- e.g. when switching stores from the header or verifying a US ZIP.
  switcherOpen: false,
  switcherMandatory: false,
  switcherInitialView: null, // null -> 2-box home ('home'), 'us', or 'indian'
  pendingUsStore: null,      // target US Grocery store awaiting ZIP verification

  openSwitcher: (mandatory = false, options = {}) => set({
    switcherOpen: true,
    switcherMandatory: mandatory,
    switcherInitialView: options.view || null,
    pendingUsStore: options.pendingStore || null,
  }),
  closeSwitcher: () => set({
    switcherOpen: false,
    switcherMandatory: false,
    switcherInitialView: null,
    pendingUsStore: null,
  }),

  setUsZipCode: (rawZip) => {
    const zip = normalizeUsZip(rawZip);
    try {
      if (zip) localStorage.setItem(LS_ZIP_KEY, zip);
      else localStorage.removeItem(LS_ZIP_KEY);
    } catch { /* ignore */ }
    const current = get().selectedStore;
    // If currently in a US Grocery store that does NOT serve the new ZIP,
    // clear selection + cart so an out-of-area cart can never proceed.
    if (current && isUsGroceryStore(current) && !storeServesZip(current, zip)) {
      try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ }
      useCartStore.getState().clear();
      set({ usZipCode: zip, selectedStore: null });
      return;
    }
    set({ usZipCode: zip });
  },

  // Load approved, listed stores once and resolve any persisted selection.
  // Delisted stores are excluded from customer browsing while their history
  // stays intact in Firestore.
  ensureStores: async () => {
    if (get().loaded || get().loading) return;
    set({ loading: true });
    try {
      const approved = await listStores(STORE_STATUS.APPROVED);
      const stores = approved.filter(isStoreListed);
      const savedId = localStorage.getItem(LS_KEY);
      const savedZip = get().usZipCode;
      let current = stores.find((s) => s.id === savedId) || null;
      if (current && isUsGroceryStore(current) && !storeServesZip(current, savedZip)) {
        current = null;
      }
      set({ stores, selectedStore: current, loaded: true, loading: false });
    } catch (e) {
      console.error('Failed to load stores', e);
      set({ loading: false });
    }
  },

  // Switch business. Cart is per-store, so switching clears it.
  setStore: (store) => {
    if (!store) return;
    if (store.id === get().selectedStore?.id) return;
    try { localStorage.setItem(LS_KEY, store.id); } catch { /* ignore */ }
    useCartStore.getState().clear();
    set({ selectedStore: store });
  },

  refreshStores: async () => {
    const approved = await listStores(STORE_STATUS.APPROVED);
    const stores = approved.filter(isStoreListed);
    const currentId = get().selectedStore?.id;
    const updatedCurrent = currentId ? (stores.find((s) => s.id === currentId) || null) : null;
    if (currentId && !updatedCurrent) {
      try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ }
    }
    set({ stores, selectedStore: updatedCurrent });
  },
}));
