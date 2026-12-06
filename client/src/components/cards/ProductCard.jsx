import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext.jsx';
import { useWishlist } from '../../contexts/WishlistContext.jsx';
import SmartImage from '../common/SmartImage.jsx';
import { scarcityMessage } from '../../utils/scarcity.js';

function formatCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return value || '₹0';
  }

  return `₹${amount.toLocaleString('en-IN')}`;
}

function resolveOriginalPrice(product, currentPrice) {
  const explicitOriginalPrice = Number(product.originalPrice);
  if (Number.isFinite(explicitOriginalPrice) && explicitOriginalPrice >= currentPrice) {
    return explicitOriginalPrice;
  }

  const discountPercent = Number(product.discountPercent ?? product.discount ?? 0);
  if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100) {
    return null;
  }

  return Number((currentPrice / (1 - discountPercent / 100)).toFixed(2));
}

function ProductCard({ product, index, animation, onAddToCart }) {
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const [selectedVariantId, setSelectedVariantId] = useState(
    hasVariants ? String(product.variants[0]._id || 0) : null
  );
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const [cartBurst, setCartBurst] = useState(false);
  const [wishlistBurst, setWishlistBurst] = useState(false);
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isWishlisted, buildWishlistId } = useWishlist();
  const wishlistId = buildWishlistId(product);
  const isFavorite = isWishlisted(wishlistId);
  const productDetailPath = `/product/${product?._id || product?.id || ''}`;

  // Resolve active variant or fall back to base product price
  const selectedVariant = hasVariants
    ? product.variants.find((v) => String(v._id || v.weight) === selectedVariantId) ||
      product.variants[0]
    : null;

  const activePrice = selectedVariant ? selectedVariant.price : product.price;
  const activeStock = selectedVariant ? selectedVariant.stock : product.stock;
  const scarcityText = scarcityMessage(product, activeStock);

  const discountValue = Math.max(0, Number(product.discountPercent ?? product.discount ?? 0));
  const discountText =
    discountValue > 0 ? product.discountLabel || `${discountValue}% OFF` : product.discountLabel || 'Fresh Stock';
  const numericCurrentPrice = Number(activePrice);
  const currentPrice = formatCurrency(activePrice);
  const originalPriceValue = resolveOriginalPrice(product, numericCurrentPrice);
  const originalPrice = originalPriceValue ? formatCurrency(originalPriceValue) : '';
  const ratingValue = Number(product.rating ?? 4.8);
  const ratingLabel = ratingValue.toFixed(1);
  const filledStars = Math.max(0, Math.min(5, Math.round(ratingValue)));

  const decreaseQty = () => setQuantity((value) => Math.max(1, value - 1));
  const increaseQty = () => setQuantity((value) => Math.min(20, value + 1));

  const handleAddToCart = () => {
    const cartItem = selectedVariant
      ? { ...product, price: selectedVariant.price, selectedVariant }
      : product;
    addToCart(cartItem, quantity);
    setIsAdded(true);
    setCartBurst(true);
    if (typeof onAddToCart === 'function') {
      onAddToCart({ product: cartItem, quantity });
    }

    toast.success(`${product.name}${selectedVariant ? ` (${selectedVariant.weight})` : ''} added to cart`);

    window.setTimeout(() => {
      setIsAdded(false);
      setCartBurst(false);
    }, 1200);
  };

  const toggleFavorite = () => {
    if (isFavorite) {
      removeFromWishlist(wishlistId);
      toast('Removed from wishlist');
      return;
    }

    addToWishlist(product);
    setWishlistBurst(true);
    toast.success('Added to wishlist');

    window.setTimeout(() => {
      setWishlistBurst(false);
    }, 650);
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
          aria-pressed={isFavorite}
          className={`absolute right-3 top-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur transition ${
            isFavorite
              ? 'border-rose-300 bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-[0_14px_28px_rgba(225,29,72,0.28)]'
              : 'border-white/80 bg-white/85 text-brand-800 hover:bg-white'
          }`}
          initial={false}
          animate={isFavorite ? { scale: 1.08 } : { scale: 1 }}
          transition={{ type: 'spring', stiffness: 380, damping: 20, mass: 0.7 }}
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.06, y: -1 }}
          onClick={toggleFavorite}
        >
          <span className="sr-only">Wishlist</span>
          <motion.svg
            viewBox="0 0 24 24"
            className="h-4.5 w-4.5"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="1.8"
            initial={false}
            animate={{ scale: isFavorite ? 1.06 : 1 }}
            transition={{ type: 'spring', stiffness: 440, damping: 22 }}
          >
            <path d="M12 20.5 4.8 13.6a4.7 4.7 0 0 1 6.7-6.5L12 7.6l.5-.5a4.7 4.7 0 0 1 6.7 6.5Z" />
            <motion.path
              d="M12 20.5 4.8 13.6a4.7 4.7 0 0 1 6.7-6.5L12 7.6l.5-.5a4.7 4.7 0 0 1 6.7 6.5Z"
              initial={false}
              animate={{ fillOpacity: isFavorite ? 1 : 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            />
          </motion.svg>

          <AnimatePresence>
            {wishlistBurst ? (
              <motion.span
                initial={{ scale: 0.4, opacity: 0.8 }}
                animate={{ scale: 1.9, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border border-rose-200"
              />
            ) : null}
          </AnimatePresence>
        </motion.button>

        <Link to={productDetailPath} aria-label={`View details for ${product.name}`}>
          <SmartImage
            src={product.image}
            alt={product.name}
            className="h-56 w-full object-cover transition duration-700 group-hover:scale-110"
          />
        </Link>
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

        <h3 className="text-[1.42rem] font-semibold leading-tight text-brand-900">
          <Link to={productDetailPath} className="hover:text-brand-700" aria-label={`Open ${product.name} details`}>
            {product.name}
          </Link>
        </h3>
        <p className="text-sm text-stone-600">{product.weight || product.description || 'Premium selection'}</p>

        {/* Weight variant selector */}
        {hasVariants && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {product.variants.map((v) => {
              const vid = String(v._id || v.weight);
              const isSelected = selectedVariantId === vid;
              return (
                <button
                  key={vid}
                  type="button"
                  onClick={() => setSelectedVariantId(vid)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    isSelected
                      ? 'border-brand-700 bg-brand-800 text-white'
                      : 'border-brand-200 bg-white text-brand-700 hover:border-brand-400'
                  }`}
                >
                  {v.weight}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-end gap-2 pt-1.5">
          <p className="text-2xl font-semibold text-brand-900">{currentPrice}</p>
          {originalPrice ? <p className="text-sm text-stone-500 line-through">{originalPrice}</p> : null}
          <span className="premium-chip ml-auto border-[#d7b184] bg-[#fff6e9] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-brand-700">
            {Number(activeStock) > 0 ? 'Fresh' : 'Sold Out'}
          </span>
        </div>
        {scarcityText ? <p className="pt-1 text-xs font-semibold text-rose-700">{scarcityText}</p> : null}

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
            disabled={Number(product.stock) < 1}
            whileTap={{ scale: 0.95 }}
            whileHover={{ y: -1 }}
            className="relative overflow-hidden rounded-full border border-brand-700 bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="relative z-[2] inline-flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16l-1.4 7.2a2 2 0 0 1-2 1.6H9.1a2 2 0 0 1-2-1.6L5.7 6.9A2 2 0 0 0 3.8 5.3H2" />
                <circle cx="9.2" cy="19" r="1.6" />
                <circle cx="17" cy="19" r="1.6" />
              </svg>
              {Number(product.stock) > 0 ? 'Add to Cart' : 'Out of Stock'}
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
