import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CART_STORAGE_KEY = 'ng_cart_items';
const BUY_NOW_STORAGE_KEY = 'ng_buy_now_item';
const CartContext = createContext(null);

function isMongoObjectId(value) {
  return typeof value === 'string' && /^[a-f\d]{24}$/i.test(value.trim());
}

function parseStoredCartItems() {
  try {
    const rawValue = localStorage.getItem(CART_STORAGE_KEY);
    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function normalizePrice(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return 0;
}

function normalizeItem(product, quantity) {
  const backendProductId =
    (isMongoObjectId(String(product?._id || '')) && String(product._id)) ||
    (isMongoObjectId(String(product?.productId || '')) && String(product.productId)) ||
    (isMongoObjectId(String(product?.backendProductId || '')) && String(product.backendProductId)) ||
    null;

  const selectedVariant =
    product?.selectedVariant && typeof product.selectedVariant === 'object'
      ? {
          id: String(product.selectedVariant._id || '').trim(),
          weight: String(product.selectedVariant.weight || '').trim(),
          price: normalizePrice(product.selectedVariant.price),
          stock: Number(product.selectedVariant.stock || 0)
        }
      : null;

  const variantKey = selectedVariant?.id || selectedVariant?.weight || '';
  const fallbackId = String(product?.name || '').toLowerCase().replace(/\s+/g, '-');

  return {
    id:
      (backendProductId && variantKey && `${backendProductId}::${variantKey}`) ||
      backendProductId ||
      product?.id ||
      fallbackId ||
      `item-${Date.now()}`,
    backendProductId,
    name: product?.name || 'Premium Product',
    note: selectedVariant?.weight || product?.weight || product?.category || 'Curated selection',
    image: product?.image || '',
    price: selectedVariant ? selectedVariant.price : normalizePrice(product?.price),
    selectedVariant,
    quantity: Math.max(1, Math.min(20, Number(quantity) || 1))
  };
}

function parseStoredBuyNowItem() {
  try {
    const raw = sessionStorage.getItem(BUY_NOW_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_error) {
    return null;
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState([]);
  // "Buy Now" item: checked out on its own, never merged into the cart.
  const [buyNowItem, setBuyNowItemState] = useState(() => parseStoredBuyNowItem());

  useEffect(() => {
    setItems(parseStoredCartItems());
  }, []);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addToCart = (product, quantity = 1) => {
    const nextItem = normalizeItem(product, quantity);

    setItems((current) => {
      const existingIndex = current.findIndex((item) => item.id === nextItem.id);
      if (existingIndex === -1) {
        return [nextItem, ...current];
      }

      return current.map((item, index) => {
        if (index !== existingIndex) {
          return item;
        }

        return {
          ...item,
          quantity: Math.max(1, Math.min(20, item.quantity + nextItem.quantity))
        };
      });
    });
  };

  const updateQuantity = (itemId, nextQuantity) => {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== itemId) {
          return item;
        }

        return {
          ...item,
          quantity: Math.max(1, Math.min(20, Number(nextQuantity) || 1))
        };
      })
    );
  };

  const removeFromCart = (itemId) => {
    setItems((current) => current.filter((item) => item.id !== itemId));
  };

  const clearCart = () => {
    setItems([]);
  };

  const setBuyNowItem = (product, quantity = 1) => {
    const item = normalizeItem(product, quantity);
    sessionStorage.setItem(BUY_NOW_STORAGE_KEY, JSON.stringify(item));
    setBuyNowItemState(item);
  };

  const clearBuyNow = () => {
    sessionStorage.removeItem(BUY_NOW_STORAGE_KEY);
    setBuyNowItemState(null);
  };

  const itemCount = useMemo(
    () => items.reduce((total, item) => total + item.quantity, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((total, item) => total + item.price * item.quantity, 0),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      itemCount,
      subtotal,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
      buyNowItem,
      setBuyNowItem,
      clearBuyNow
    }),
    [items, itemCount, subtotal, buyNowItem]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within CartProvider.');
  }

  return context;
}