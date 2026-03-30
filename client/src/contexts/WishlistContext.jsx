import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  AUTH_SESSION_CHANGED_EVENT,
  CUSTOMER_TOKEN_KEY,
  getStoredAuthToken
} from '../services/auth/authStorage.js';
import { addWishlistItem, fetchWishlist, removeWishlistItem } from '../services/wishlist/wishlistApi.js';

const WISHLIST_STORAGE_KEY = 'ng_wishlist_items';
const WISHLIST_CONTEXT_GLOBAL_KEY = '__NG_WISHLIST_CONTEXT__';

const WishlistContext =
  globalThis[WISHLIST_CONTEXT_GLOBAL_KEY] || createContext(null);

if (!globalThis[WISHLIST_CONTEXT_GLOBAL_KEY]) {
  globalThis[WISHLIST_CONTEXT_GLOBAL_KEY] = WishlistContext;
}

const OBJECT_ID_REGEX = /^[a-f0-9]{24}$/i;

function toIdString(value) {
  if (!value) {
    return '';
  }

  if (typeof value === 'string') {
    return value;
  }

  if (typeof value?.toString === 'function') {
    return value.toString();
  }

  return '';
}

function getBackendProductId(product) {
  const candidates = [product?.backendProductId, product?.productId, product?._id, product?.id];

  for (const candidate of candidates) {
    const normalized = toIdString(candidate).trim();
    if (OBJECT_ID_REGEX.test(normalized)) {
      return normalized;
    }
  }

  return '';
}

function buildWishlistId(product) {
  if (typeof product === 'string') {
    return product;
  }

  const backendProductId = getBackendProductId(product);
  if (backendProductId) {
    return `product:${backendProductId}`;
  }

  const idParts = [product?.id, product?.slug, product?.name, product?.category, product?.weight]
    .filter(Boolean)
    .join('::')
    .trim()
    .toLowerCase();

  return idParts.replace(/\s+/g, '-').replace(/[^a-z0-9:-]/g, '') || 'wishlist-item';
}

function normalizeWishlistItem(product) {
  const backendProductId = getBackendProductId(product);

  return {
    id: buildWishlistId(product),
    backendProductId: backendProductId || null,
    name: product?.name || 'Premium Product',
    category: product?.category || 'Curated collection',
    weight: product?.weight || '',
    price: product?.price || '',
    originalPrice: product?.originalPrice || '',
    rating: product?.rating || null,
    image: product?.image || ''
  };
}

function dedupeItems(items) {
  const seenIds = new Set();

  return items.filter((item) => {
    if (!item?.id || seenIds.has(item.id)) {
      return false;
    }

    seenIds.add(item.id);
    return true;
  });
}

function mergeWishlistItems(localItems, remoteItems) {
  return dedupeItems([...remoteItems, ...localItems].map(normalizeWishlistItem));
}

function normalizeBackendWishlistProducts(products) {
  return (Array.isArray(products) ? products : []).map(normalizeWishlistItem);
}

function parseStoredWishlist() {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return dedupeItems(parsed.map(normalizeWishlistItem));
  } catch (_error) {
    return [];
  }
}

function wishlistReducer(state, action) {
  switch (action.type) {
    case 'hydrate':
      return dedupeItems(action.payload);

    case 'add': {
      const nextItem = normalizeWishlistItem(action.payload);
      if (state.some((item) => item.id === nextItem.id)) {
        return state;
      }

      return [nextItem, ...state];
    }

    case 'remove':
      return state.filter((item) => item.id !== action.payload);

    case 'toggle': {
      const nextItem = normalizeWishlistItem(action.payload);
      const exists = state.some((item) => item.id === nextItem.id);
      return exists ? state.filter((item) => item.id !== nextItem.id) : [nextItem, ...state];
    }

    case 'clear':
      return [];

    default:
      return state;
  }
}

export function WishlistProvider({ children }) {
  const [token, setToken] = useState('');
  const [isAuthReady, setIsAuthReady] = useState(false);
  const isAuthenticated = Boolean(token);
  const [items, dispatch] = useReducer(wishlistReducer, []);
  const itemsRef = useRef([]);
  const syncedTokenRef = useRef('');

  useEffect(() => {
    setToken(getStoredAuthToken());
    setIsAuthReady(true);

    const syncFromStorage = () => {
      setToken(getStoredAuthToken());
    };

    const onStorage = (event) => {
      if (event.key === CUSTOMER_TOKEN_KEY) {
        syncFromStorage();
      }
    };

    window.addEventListener(AUTH_SESSION_CHANGED_EVENT, syncFromStorage);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(AUTH_SESSION_CHANGED_EVENT, syncFromStorage);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    dispatch({ type: 'hydrate', payload: parseStoredWishlist() });
  }, []);

  useEffect(() => {
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    const syncWishlist = (event) => {
      if (event.key !== WISHLIST_STORAGE_KEY) {
        return;
      }

      dispatch({ type: 'hydrate', payload: parseStoredWishlist() });
    };

    window.addEventListener('storage', syncWishlist);
    return () => window.removeEventListener('storage', syncWishlist);
  }, []);

  useEffect(() => {
    if (!isAuthReady) {
      return;
    }

    if (!isAuthenticated || !token) {
      syncedTokenRef.current = '';
      return;
    }

    if (syncedTokenRef.current === token) {
      return;
    }

    let cancelled = false;

    const mergeGuestWishlistIntoBackend = async () => {
      try {
        const localSnapshot = itemsRef.current;
        const initialRemote = await fetchWishlist();
        const remoteItems = normalizeBackendWishlistProducts(initialRemote.products);
        const remoteIds = new Set(remoteItems.map((item) => item.backendProductId).filter(Boolean));

        const missingSyncableItems = localSnapshot.filter(
          (item) => item.backendProductId && !remoteIds.has(item.backendProductId)
        );

        if (missingSyncableItems.length > 0) {
          await Promise.allSettled(
            missingSyncableItems.map((item) => addWishlistItem(item.backendProductId))
          );
        }

        const finalRemote = missingSyncableItems.length > 0 ? await fetchWishlist() : initialRemote;
        const mergedItems = mergeWishlistItems(
          localSnapshot,
          normalizeBackendWishlistProducts(finalRemote.products)
        );

        if (!cancelled) {
          dispatch({ type: 'hydrate', payload: mergedItems });
          syncedTokenRef.current = token;
        }
      } catch (_error) {
        if (!cancelled) {
          syncedTokenRef.current = token;
        }
      }
    };

    mergeGuestWishlistIntoBackend();

    return () => {
      cancelled = true;
    };
  }, [token, isAuthenticated, isAuthReady]);

  const wishlistedIds = useMemo(() => new Set(items.map((item) => item.id)), [items]);

  const addToWishlist = async (product) => {
    const normalized = normalizeWishlistItem(product);
    dispatch({ type: 'add', payload: normalized });

    if (isAuthenticated && normalized.backendProductId) {
      try {
        await addWishlistItem(normalized.backendProductId);
      } catch (_error) {
        dispatch({ type: 'remove', payload: normalized.id });
        return { ok: false };
      }
    }

    return { ok: true, item: normalized };
  };

  const removeFromWishlist = async (productOrId) => {
    const targetId = buildWishlistId(productOrId);
    const existingItem = itemsRef.current.find((item) => item.id === targetId);

    dispatch({ type: 'remove', payload: targetId });

    if (isAuthenticated && existingItem?.backendProductId) {
      try {
        await removeWishlistItem(existingItem.backendProductId);
      } catch (_error) {
        dispatch({ type: 'add', payload: existingItem });
        return { ok: false };
      }
    }

    return { ok: true };
  };

  const toggleWishlist = async (product) => {
    if (isWishlisted(product)) {
      return removeFromWishlist(product);
    }

    return addToWishlist(product);
  };

  const clearWishlist = async () => {
    const existingItems = itemsRef.current;
    dispatch({ type: 'clear' });

    if (isAuthenticated) {
      const backendIds = existingItems.map((item) => item.backendProductId).filter(Boolean);

      try {
        await Promise.allSettled(backendIds.map((productId) => removeWishlistItem(productId)));
      } catch (_error) {
        dispatch({ type: 'hydrate', payload: existingItems });
        return { ok: false };
      }
    }

    return { ok: true };
  };

  const isWishlisted = (productOrId) => wishlistedIds.has(buildWishlistId(productOrId));

  const itemCount = items.length;

  const value = useMemo(
    () => ({
      items,
      itemCount,
      wishlistedIds,
      addToWishlist,
      removeFromWishlist,
      toggleWishlist,
      clearWishlist,
      isWishlisted,
      buildWishlistId,
      getBackendProductId
    }),
    [items, itemCount, wishlistedIds, isAuthenticated]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within WishlistProvider.');
  }

  return context;
}
