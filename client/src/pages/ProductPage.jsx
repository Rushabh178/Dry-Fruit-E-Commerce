import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import SmartImage from '../components/common/SmartImage.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { useCart } from '../contexts/CartContext.jsx';
import { useWishlist } from '../contexts/WishlistContext.jsx';
import { getProduct } from '../services/products/productsApi.js';
import { getHomepageSettings } from '../services/site/siteApi.js';
import { getProductReviews, submitProductReview } from '../services/orders/ordersApi.js';
import { scarcityMessage } from '../utils/scarcity.js';

const DEFAULT_BENEFITS = [
  'Naturally rich in nutrients and clean energy',
  'Carefully curated premium-grade quality',
  'Perfect for daily wellness and mindful snacking'
];

const STORAGE_INSTRUCTIONS = [
  'Store in an airtight container in a cool, dry place.',
  'Refrigerate after opening for longer freshness.',
  'Keep away from direct sunlight and moisture.'
];

const DELIVERY_INFO = [
  'Same-day dispatch for orders placed before 2 PM.',
  'Estimated delivery in 2-5 business days based on location.',
  'Secure, food-safe premium packaging for every order.'
];

function formatCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '₹0';
  return `₹${amount.toLocaleString('en-IN')}`;
}

function resolveBenefits(product) {
  const category = String(product?.category || '').toLowerCase();

  if (category.includes('almond')) {
    return [
      'High in vitamin E and healthy fats for skin and heart support',
      'Good source of protein for active daily nutrition',
      'Naturally satisfying snack with clean energy'
    ];
  }

  if (category.includes('cashew')) {
    return [
      'Contains key minerals such as magnesium and zinc',
      'Creamy texture ideal for snacking and recipes',
      'Balanced energy booster for busy schedules'
    ];
  }

  if (category.includes('walnut')) {
    return [
      'Naturally rich in omega-3 fatty acids',
      'Supports balanced nutrition and wellness goals',
      'Crunchy premium kernels with consistent quality'
    ];
  }

  return DEFAULT_BENEFITS;
}

function ProductPage() {
  const { id, productSlug } = useParams();
  const productId = (id || productSlug || '').trim();
  const navigate = useNavigate();

  const { addToCart, setBuyNowItem } = useCart();
  const { addToWishlist, removeFromWishlist, isWishlisted, buildWishlistId } = useWishlist();

  const [product, setProduct] = useState(null);
  const [siteDefaults, setSiteDefaults] = useState(null);

  useEffect(() => {
    getHomepageSettings()
      .then((site) => setSiteDefaults(site?.productDefaults || null))
      .catch(() => {});
  }, []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedImage, setSelectedImage] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [reviews, setReviews] = useState([]);
  const [comment, setComment] = useState('');
  const [rating, setRating] = useState(0);

  useEffect(() => {
    let mounted = true;

    async function loadProductDetails() {
      if (!productId) {
        setError('Product not found.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError('');

      const [productResult, reviewsResult] = await Promise.allSettled([
        getProduct(productId),
        getProductReviews(productId)
      ]);

      if (!mounted) return;

      if (productResult.status === 'fulfilled' && productResult.value) {
        const fetchedProduct = productResult.value;
        setProduct(fetchedProduct);

        const initialGallery = [
          fetchedProduct.image,
          ...(Array.isArray(fetchedProduct.images) ? fetchedProduct.images : []),
          ...(Array.isArray(fetchedProduct.gallery) ? fetchedProduct.gallery : [])
        ].filter(Boolean);
        setSelectedImage(initialGallery[0] || '');

        if (Array.isArray(fetchedProduct.variants) && fetchedProduct.variants.length > 0) {
          setSelectedVariantId(String(fetchedProduct.variants[0]._id || fetchedProduct.variants[0].weight));
        } else {
          setSelectedVariantId('base');
        }
      } else {
        setProduct(null);
        setError('Unable to load product details right now.');
      }

      if (reviewsResult.status === 'fulfilled') {
        setReviews(Array.isArray(reviewsResult.value) ? reviewsResult.value : []);
      } else {
        setReviews([]);
      }

      setLoading(false);
    }

    loadProductDetails();

    return () => {
      mounted = false;
    };
  }, [productId]);

  const gallery = useMemo(() => {
    if (!product) return [];
    const unique = new Set();
    const images = [
      product.image,
      ...(Array.isArray(product.images) ? product.images : []),
      ...(Array.isArray(product.gallery) ? product.gallery : [])
    ].filter(Boolean);

    return images.filter((img) => {
      if (unique.has(img)) return false;
      unique.add(img);
      return true;
    });
  }, [product]);

  const variants = useMemo(() => {
    if (!product) return [];
    if (Array.isArray(product.variants) && product.variants.length > 0) return product.variants;
    return [{ _id: 'base', weight: product.weight || 'Default', price: product.price, stock: product.stock }];
  }, [product]);

  const selectedVariant = useMemo(() => {
    if (!variants.length) return null;
    return (
      variants.find((variant) => String(variant._id || variant.weight) === selectedVariantId) || variants[0]
    );
  }, [variants, selectedVariantId]);

  const activePrice = Number(selectedVariant?.price ?? product?.price ?? 0);
  const activeStock = Number(selectedVariant?.stock ?? product?.stock ?? 0);

  const wishlistId = product ? buildWishlistId(product) : '';
  const isFavorite = wishlistId ? isWishlisted(wishlistId) : false;

  const handleAddToCart = () => {
    if (!product || activeStock < 1) {
      toast.error('This item is out of stock.');
      return;
    }

    const cartItem = selectedVariant
      ? { ...product, price: selectedVariant.price, selectedVariant }
      : product;

    addToCart(cartItem, quantity);
    toast.success(`${product.name}${selectedVariant ? ` (${selectedVariant.weight})` : ''} added to cart`);
  };

  const handleBuyNow = () => {
    if (activeStock < 1) {
      toast.error('This item is out of stock.');
      return;
    }
    // Buy Now checks out ONLY this item — the cart is left untouched.
    const buyNowItem = selectedVariant
      ? { ...product, price: selectedVariant.price, selectedVariant }
      : product;
    setBuyNowItem(buyNowItem, quantity);
    navigate('/checkout?mode=buy-now');
  };

  const handleToggleWishlist = () => {
    if (!product) return;

    if (isFavorite) {
      removeFromWishlist(wishlistId);
      toast('Removed from wishlist');
      return;
    }

    addToWishlist(product);
    toast.success('Added to wishlist');
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!rating) {
      toast.error('Please choose a star rating first.');
      return;
    }
    if (!comment.trim()) {
      toast.error('Please add a review comment first.');
      return;
    }

    try {
      const review = await submitProductReview(productId, { rating, comment });
      setReviews((current) => [review, ...current]);
      setComment('');
      setRating(0);
      toast.success('Review submitted');
    } catch {
      toast.error('Unable to submit review right now.');
    }
  };

  if (loading) {
    return (
      <section className="space-y-4 pb-20">
        <div className="skeleton-shimmer h-8 w-40 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="skeleton-shimmer h-[420px] rounded-[24px]" />
          <div className="space-y-3">
            <div className="skeleton-shimmer h-8 rounded-xl" />
            <div className="skeleton-shimmer h-20 rounded-xl" />
            <div className="skeleton-shimmer h-28 rounded-xl" />
          </div>
        </div>
      </section>
    );
  }

  if (error || !product) {
    return (
      <section className="space-y-4 pb-20">
        <h2 className="text-2xl font-semibold text-brand-900">Product Details</h2>
        <div className="rounded-[20px] border border-rose-200 bg-rose-50 px-4 py-5 text-sm text-rose-700">
          {error || 'Product not found.'}
        </div>
        <Link
          to="/products"
          className="inline-flex rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
        >
          Back to Shop
        </Link>
      </section>
    );
  }

  return (
    <motion.section className="space-y-6 pb-20" variants={staggerContainer} initial="hidden" animate="show">
      <motion.header variants={fadeUp} className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Product</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">{product.name}</h1>
      </motion.header>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <motion.article variants={fadeUp} className="space-y-3">
          <div className="overflow-hidden rounded-[26px] border border-white/80 bg-white/90 shadow-premium">
            <SmartImage
              src={selectedImage || product.image}
              alt={product.name}
              className="h-[420px] w-full object-cover"
            />
          </div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {gallery.map((image) => (
              <button
                key={image}
                type="button"
                onClick={() => setSelectedImage(image)}
                className={`overflow-hidden rounded-xl border transition ${
                  selectedImage === image
                    ? 'border-brand-700 ring-2 ring-brand-200'
                    : 'border-brand-100 hover:border-brand-300'
                }`}
              >
                <SmartImage src={image} alt={`${product.name} gallery`} className="h-20 w-full object-cover" />
              </button>
            ))}
          </div>
        </motion.article>

        <motion.article variants={fadeUp} className="space-y-4 rounded-[26px] border border-white/80 bg-white/90 p-5 shadow-premium">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{product.category || 'Premium Collection'}</p>
          <p className="text-sm leading-relaxed text-stone-700">{product.description || 'Premium quality product with trusted freshness.'}</p>

          {activeStock < 1 ? (
            <div className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">Out of stock</div>
          ) : scarcityMessage(product, activeStock) ? (
            <div className="rounded-2xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {scarcityMessage(product, activeStock)}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm font-semibold text-brand-900">Weight</p>
            <div className="flex flex-wrap gap-2">
              {variants.map((variant) => {
                const variantId = String(variant._id || variant.weight);
                const active = selectedVariantId === variantId;
                return (
                  <button
                    key={variantId}
                    type="button"
                    onClick={() => setSelectedVariantId(variantId)}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                      active
                        ? 'border-brand-700 bg-brand-800 text-white'
                        : 'border-brand-200 bg-white text-brand-700 hover:border-brand-400'
                    }`}
                  >
                    {variant.weight}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-end gap-3">
            <p className="text-3xl font-semibold text-brand-900">{formatCurrency(activePrice)}</p>
            <p className="text-sm text-stone-500">Price updates per selected weight</p>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center rounded-full border border-brand-200 bg-brand-50/80 p-1">
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                className="h-8 w-8 rounded-full text-lg font-semibold text-brand-800 hover:bg-brand-100"
                aria-label="Decrease quantity"
              >
                -
              </button>
              <span className="min-w-8 text-center text-sm font-semibold text-brand-900">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((value) => Math.min(20, value + 1))}
                className="h-8 w-8 rounded-full text-lg font-semibold text-brand-800 hover:bg-brand-100"
                aria-label="Increase quantity"
              >
                +
              </button>
            </div>
            <button
              type="button"
              onClick={handleToggleWishlist}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                isFavorite
                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                  : 'border-brand-200 bg-white text-brand-700 hover:border-brand-400'
              }`}
            >
              {isFavorite ? 'Wishlisted' : 'Wishlist'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={activeStock < 1}
              className="rounded-full border border-brand-700 bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              Add to Cart
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              disabled={activeStock < 1}
              className="rounded-full border border-brand-200 bg-white px-5 py-2 text-sm font-semibold text-brand-800 disabled:opacity-60"
            >
              Buy Now
            </button>
          </div>
        </motion.article>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <motion.article variants={fadeUp} className="rounded-[22px] border border-white/80 bg-white/90 p-4 shadow-premium">
          <h3 className="text-lg font-semibold text-brand-900">Benefits</h3>
          <ul className="mt-2 space-y-2 text-sm text-stone-700">
            {(product.benefits?.length ? product.benefits : resolveBenefits(product)).map((item) => (
              <li key={item} className="flex gap-2"><span className="text-brand-700">•</span><span>{item}</span></li>
            ))}
          </ul>
        </motion.article>

        <motion.article variants={fadeUp} className="rounded-[22px] border border-white/80 bg-white/90 p-4 shadow-premium">
          <h3 className="text-lg font-semibold text-brand-900">Storage Instructions</h3>
          <ul className="mt-2 space-y-2 text-sm text-stone-700">
            {(product.storageInstructions?.length
              ? product.storageInstructions
              : siteDefaults?.storageInstructions?.length
                ? siteDefaults.storageInstructions
                : STORAGE_INSTRUCTIONS
            ).map((item) => (
              <li key={item} className="flex gap-2"><span className="text-brand-700">•</span><span>{item}</span></li>
            ))}
          </ul>
        </motion.article>

        <motion.article variants={fadeUp} className="rounded-[22px] border border-white/80 bg-white/90 p-4 shadow-premium">
          <h3 className="text-lg font-semibold text-brand-900">Delivery Info</h3>
          <ul className="mt-2 space-y-2 text-sm text-stone-700">
            {(product.deliveryInfo?.length
              ? product.deliveryInfo
              : siteDefaults?.deliveryInfo?.length
                ? siteDefaults.deliveryInfo
                : DELIVERY_INFO
            ).map((item) => (
              <li key={item} className="flex gap-2"><span className="text-brand-700">•</span><span>{item}</span></li>
            ))}
          </ul>
        </motion.article>
      </div>

      <motion.article variants={fadeUp} className="rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-premium">
        <h3 className="text-xl font-semibold text-brand-900">Customer Reviews</h3>
        <form className="mt-3 space-y-3" onSubmit={submitReview}>
          <div role="radiogroup" aria-label="Your rating" className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                onClick={() => setRating(n)}
                className={`text-3xl leading-none transition active:scale-90 ${n <= rating ? 'text-amber-500' : 'text-stone-300'}`}
              >
                ★
              </button>
            ))}
            <span className="ml-2 text-xs text-stone-500">{rating ? `${rating}/5` : 'Tap to rate'}</span>
          </div>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            placeholder="Share your experience with this product"
            className="w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-sm outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
          >
            Submit Review
          </button>
        </form>

        <div className="mt-4 space-y-3">
          {reviews.length === 0 ? <p className="text-sm text-stone-600">No reviews yet.</p> : null}
          {reviews.map((review) => (
            <div
              key={review.id || review._id || review.createdAt}
              className="rounded-2xl border border-brand-100 bg-brand-50/70 p-3"
            >
              <p className="text-sm font-semibold text-brand-900">{review.author || 'Customer'}</p>
              <p className="text-sm leading-none text-amber-500" aria-label={`Rating ${review.rating || 0} out of 5`}>
                {'★'.repeat(review.rating || 0)}<span className="text-stone-300">{'★'.repeat(5 - (review.rating || 0))}</span>
              </p>
              <p className="mt-1 text-sm text-stone-700">{review.comment}</p>
            </div>
          ))}
        </div>
      </motion.article>
    </motion.section>
  );
}

export default ProductPage;
