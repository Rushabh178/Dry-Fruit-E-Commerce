import { createContext, useContext, useMemo, useState } from 'react';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const [items, setItems] = useState([]);

  const addToWishlist = (product) => {
    setItems((current) => {
      if (current.some((item) => item.name === product.name)) {
        return current;
      }
      return [product, ...current];
    });
  };

  const removeFromWishlist = (productName) => {
    setItems((current) => current.filter((item) => item.name !== productName));
  };

  const isWishlisted = (productName) => items.some((item) => item.name === productName);

  const value = useMemo(
    () => ({
      items,
      addToWishlist,
      removeFromWishlist,
      isWishlisted
    }),
    [items]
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
