import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { useCart } from '../../contexts/CartContext.jsx';
import { useWishlist } from '../../contexts/WishlistContext.jsx';
import SmartImage from '../common/SmartImage.jsx';

function ProductCard({ product, index, animation, onAddToCart }) {
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [cartBurst, setCartBurst] = useState(false);
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isWishlisted } = useWishlist();
  const isFavorite = isWishlisted(product.name);

  const discountValue = Number(product.discountPercent ?? product.discount ?? 15);
  const discountText = product.discountLabel || `${discountValue}% OFF`;
  const currentPrice = product.price || '$24';
  const originalPrice = product.originalPrice || '$32';
  const ratingValue = Number(product.rating ?? 4.8);
  const ratingLabel = ratingValue.toFixed(1);
  const filledStars = Math.max(0, Math.min(5, Math.round(ratingValue)));

  const decreaseQty = () => setQuantity((value) => Math.max(1, value - 1));
  const increaseQty = () => setQuantity((value) => Math.min(20, value + 1));

  const handleAddToCart = () => {
    addToCart(product, quantity);
    setIsAdded(true);
    setCartBurst(true);
    if (typeof onAddToCart === 'function') {
      onAddToCart({ product, quantity });
    }

    toast.success(`${product.name} added to cart`);

    window.setTimeout(() => {
      setIsAdded(false);
      setCartBurst(false);
    }, 1200);
  };

  const toggleFavorite = () => {
    if (isFavorite) {
      removeFromWishlist(product.name);
      toast('Removed from wishlist');
      return;
    }

    addToWishlist(product);
    toast.success('Added to wishlist');
  };

  return (
    <motion.article
      variants={animation}
      className="group relative overflow-hidden rounded-[30px] border border-white/70 bg-gradient-to-br from-white/95 via-[#fff7ea] to-[#f7e8d1] p-3 shadow-[0_20px_44px_rgba(62,38,17,0.16)]"
      whileHover={{ y: -10, scale: 1.015, boxShadow: '0 26px 52px rgba(56, 34, 15, 0.22)' }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      custom={index}
    >
      <div className="pointer-events-none absolute -left-16 top-8 h-32 w-32 rounded-full bg-[#e6bf8f]/30 blur-3xl" />
      <div className="pointer-events-none absolute -right-8 bottom-10 h-24 w-24 rounded-full bg-[#f2dfc4]/60 blur-2xl" />

      <div className="relative overflow-hidden rounded-2xl border border-white/70">
        <span className="absolute left-3 top-3 z-10 rounded-full border border-white/40 bg-brand-800 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[#fff7e8] shadow-lg backdrop-blur">
          {discountText}
        </span>

        <motion.button
          type="button"
          aria-label={isFavorite ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur transition ${
            isFavorite
              ? 'border-brand-700 bg-brand-700 text-white shadow-lg'
              : 'border-white/80 bg-white/85 text-brand-800 hover:bg-white'
          }`}
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.06 }}
          onClick={toggleFavorite}
        >
          <span className="sr-only">Wishlist</span>
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8">
            <path d="M12 20.5 4.8 13.6a4.7 4.7 0 0 1 6.7-6.5L12 7.6l.5-.5a4.7 4.7 0 0 1 6.7 6.5Z" />
          </svg>
        </motion.button>

        <SmartImage
          src={product.image}
          alt={product.name}
          className="h-56 w-full object-cover transition duration-700 group-hover:scale-110"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#2f1d0f]/35 via-[#2f1d0f]/5 to-transparent" />
      </div>

      <div className="space-y-2.5 p-2.5 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-600">{product.category}</p>
          <div className="inline-flex items-center gap-1 rounded-full border border-[#e3c79f] bg-[#fffaf1] px-2 py-1 text-[11px] font-semibold text-brand-800">
            <span className="text-[#d59a23]" aria-hidden="true">
              {'★'.repeat(filledStars)}{'☆'.repeat(5 - filledStars)}
            </span>
            <span>{ratingLabel}</span>
          </div>
        </div>

        <h3 className="text-[1.42rem] font-semibold leading-tight text-brand-900">{product.name}</h3>
        <p className="text-sm text-stone-600">{product.weight}</p>

        <div className="flex items-end gap-2 pt-1.5">
          <p className="text-2xl font-semibold text-brand-900">{currentPrice}</p>
          <p className="text-sm text-stone-500 line-through">{originalPrice}</p>
          <span className="premium-chip ml-auto border-[#d7b184] bg-[#fff6e9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-700">
            Reserve Batch
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2.5">
          <div className="flex items-center rounded-full border border-brand-200 bg-brand-50/80 p-1">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={decreaseQty}
              className="h-8 w-8 rounded-full text-lg font-semibold text-brand-800 transition hover:bg-brand-100"
            >
              -
            </button>
            <span className="min-w-8 text-center text-sm font-semibold text-brand-900">{quantity}</span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={increaseQty}
              className="h-8 w-8 rounded-full text-lg font-semibold text-brand-800 transition hover:bg-brand-100"
            >
              +
            </button>
          </div>

          <motion.button
            type="button"
            onClick={handleAddToCart}
            whileTap={{ scale: 0.95 }}
            whileHover={{ y: -1 }}
            className="relative overflow-hidden rounded-full border border-brand-700 bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
          >
            <span className="relative z-[2] inline-flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16l-1.4 7.2a2 2 0 0 1-2 1.6H9.1a2 2 0 0 1-2-1.6L5.7 6.9A2 2 0 0 0 3.8 5.3H2" />
                <circle cx="9.2" cy="19" r="1.6" />
                <circle cx="17" cy="19" r="1.6" />
              </svg>
              Add to Cart
            </span>

            <AnimatePresence>
              {cartBurst ? (
                <motion.span
                  initial={{ scale: 0.2, opacity: 0.7 }}
                  animate={{ scale: 2.4, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.55, ease: 'easeOut' }}
                  className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#f8e7ca]"
                />
              ) : null}
            </AnimatePresence>

            <AnimatePresence>
              {isAdded ? (
                <motion.span
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0 z-[3] flex items-center justify-center bg-brand-700 text-xs uppercase tracking-[0.14em]"
                >
                  Added
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.button>
        </div>
      </div>
    </motion.article>
  );
}

export default ProductCard;
