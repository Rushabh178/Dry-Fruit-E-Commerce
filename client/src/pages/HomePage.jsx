import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import ProductCard from '../components/cards/ProductCard.jsx';
import SmartImage from '../components/common/SmartImage.jsx';
import SkeletonCard from '../components/loaders/SkeletonCard.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { reviews, trustBadges } from '../data/homeContent.js';
import { listProducts } from '../services/products/productsApi.js';
import { getHomepageSettings } from '../services/site/siteApi.js';
import { getTopReviews } from '../services/reviews/reviewsApi.js';

const FALLBACK_HERO = {
  title: 'The Art of Nourishment, Curated in Gold',
  subtitle:
    'Discover hand-selected dry fruits sourced for purity, freshness, and exquisite flavor. Designed for gifting, wellness, and daily indulgence.',
  ctaText: 'Shop Signature Collection',
  secondaryCtaText: 'View Seasonal Offers',
  image:
    'https://images.unsplash.com/photo-1608797178974-15b35a64ede9?auto=format&fit=crop&w=1400&q=80'
};

function SaleBanner({ sale }) {
  if (!sale?.isActive) return null;
  const now = new Date();
  const started = !sale.startDate || now >= new Date(sale.startDate);
  const notEnded = !sale.endDate || now <= new Date(sale.endDate);
  if (!started || !notEnded) return null;
  const discountText = sale.discount > 0 ? ` — ${sale.discount}% OFF` : '';
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      animate="show"
      className="flex items-center justify-center gap-2 rounded-[20px] bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-3 text-center text-sm font-semibold text-white shadow-md"
    >
      <span>🔥</span>
      <span>
        {sale.title || 'Sale Live'}
        {discountText}
      </span>
      <span>🔥</span>
    </motion.div>
  );
}

function HomePage() {
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [reviewIndex, setReviewIndex] = useState(0);
  const [settings, setSettings] = useState(null);
  const [dbReviews, setDbReviews] = useState([]);

  useEffect(() => {
    let mounted = true;

    async function loadAll() {
      setLoadingProducts(true);
      setProductsError('');

      const [productsResult, settingsResult, reviewsResult] = await Promise.allSettled([
        listProducts(),
        getHomepageSettings(),
        getTopReviews()
      ]);

      if (!mounted) return;

      if (productsResult.status === 'fulfilled') {
        setProducts(Array.isArray(productsResult.value) ? productsResult.value : []);
      } else {
        setProducts([]);
        setProductsError('We could not load products right now.');
      }

      if (settingsResult.status === 'fulfilled') {
        setSettings(settingsResult.value);
      }

      if (reviewsResult.status === 'fulfilled' && reviewsResult.value?.length > 0) {
        setDbReviews(reviewsResult.value);
      }

      setLoadingProducts(false);
    }

    loadAll();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setReviewIndex((current) => (current + 1) % (dbReviews.length > 0 ? dbReviews.length : reviews.length));
    }, 4200);

    return () => clearInterval(intervalId);
  }, [dbReviews.length]);

  const displayReviews = useMemo(() => {
    if (dbReviews.length > 0) return dbReviews;
    return reviews.map((r) => ({
      id: r.name,
      userName: r.name,
      comment: r.quote,
      rating: 5,
      role: r.role,
      productId: null,
      productName: null
    }));
  }, [dbReviews]);

  const activeReview = useMemo(
    () => displayReviews[reviewIndex] || displayReviews[0],
    [displayReviews, reviewIndex]
  );
  const categories = useMemo(() => {
    const curated = settings?.featuredCategories;
    if (curated && curated.length > 0) return curated;

    const categoryMap = new Map();

    for (const product of products) {
      if (!product?.category || categoryMap.has(product.category)) {
        continue;
      }

      categoryMap.set(product.category, {
        name: product.category,
        image: product.image,
        key: product.category.toLowerCase().replace(/\s+/g, '-')
      });
    }

    return Array.from(categoryMap.values());
  }, [products, settings]);
  const featuredProducts = useMemo(() => {
    const featured = products.filter((product) => product.featured);
    return featured.length > 0 ? featured.slice(0, 4) : products.slice(0, 4);
  }, [products]);

  const hero = useMemo(() => {
    const cms = settings?.hero || {};
    return {
      title: cms.title || FALLBACK_HERO.title,
      subtitle: cms.subtitle || FALLBACK_HERO.subtitle,
      ctaText: cms.ctaText || FALLBACK_HERO.ctaText,
      secondaryCtaText: cms.secondaryCtaText || FALLBACK_HERO.secondaryCtaText,
      image: cms.image || FALLBACK_HERO.image
    };
  }, [settings]);

  const visibility = useMemo(
    () => ({
      hero: settings?.visibility?.hero !== false,
      featuredProducts: settings?.visibility?.featuredProducts !== false,
      offers: settings?.visibility?.offers !== false,
      testimonials: settings?.visibility?.testimonials !== false,
      categories: settings?.visibility?.categories !== false
    }),
    [settings]
  );

  const activeBanners = useMemo(() => {
    if (!settings?.banners) return [];
    const now = new Date();
    return settings.banners.filter((b) => {
      if (!b.isActive) return false;
      if (b.startDate && now < new Date(b.startDate)) return false;
      if (b.endDate && now > new Date(b.endDate)) return false;
      return true;
    });
  }, [settings]);

  const sale = settings?.sale || {};

  return (
    <div className="space-y-12 pb-24 sm:space-y-16">
      {/* Sale banner */}
      <SaleBanner sale={sale} />

      {/* Scheduled / hero banners */}
      {activeBanners.map((banner) => (
        <motion.div
          key={String(banner._id)}
          variants={fadeUp}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="overflow-hidden rounded-[28px]"
        >
          <div className="relative">
            <SmartImage
              src={banner.image}
              alt={banner.title || 'Promotional banner'}
              className="h-52 w-full object-cover sm:h-72"
            />
            {(banner.title || banner.ctaText) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 p-4 text-white">
                {banner.title && (
                  <p className="max-w-lg text-center text-2xl font-semibold sm:text-3xl">
                    {banner.title}
                  </p>
                )}
                {banner.subtitle && (
                  <p className="max-w-md text-center text-sm text-white/90">{banner.subtitle}</p>
                )}
                {banner.ctaText && (
                  /^https?:\/\//i.test(banner.ctaLink || '') ? (
                    <a
                      href={banner.ctaLink}
                      className="mt-1 rounded-full bg-white px-5 py-2 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
                    >
                      {banner.ctaText}
                    </a>
                  ) : (
                    <Link
                      to={!banner.ctaLink || banner.ctaLink === '/shop' ? '/products' : banner.ctaLink}
                      className="mt-1 rounded-full bg-white px-5 py-2 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
                    >
                      {banner.ctaText}
                    </Link>
                  )
                )}
              </div>
            )}
          </div>
        </motion.div>
      ))}

      {/* Hero */}
      {visibility.hero && (
        <motion.section
          aria-labelledby="home-hero-heading"
          className="premium-shell overflow-hidden rounded-[32px] p-5 text-brand-50 sm:p-10"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-5 sm:p-8">
            <div className="absolute -right-10 top-8 h-40 w-40 rounded-full bg-white/10 blur-3xl" />
            <div className="absolute -left-10 bottom-4 h-32 w-32 rounded-full bg-[#f8ead0]/20 blur-3xl" />
            <div className="grid gap-7 md:grid-cols-[1.1fr_1fr] md:items-center">
              <motion.div variants={fadeUp} className="space-y-5">
                <p className="premium-chip inline-flex px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-100">
                  Premium Organic Dry Fruits
                </p>
                <h1 id="home-hero-heading" className="max-w-2xl text-4xl font-semibold leading-[0.98] sm:text-5xl lg:text-6xl">
                  {hero.title}
                </h1>
                <p className="max-w-lg text-sm text-brand-100/90 sm:text-base">{hero.subtitle}</p>
                <div className="flex flex-wrap gap-3">
                  <Link
                    to="/products"
                    className="rounded-full bg-[#f8ead0] px-5 py-2.5 text-sm font-semibold text-brand-900 transition hover:bg-white"
                  >
                    {hero.ctaText}
                  </Link>
                  <a
                    href="#offers"
                    className="rounded-full border border-brand-100/30 bg-transparent px-5 py-2.5 text-sm font-semibold text-brand-100 transition hover:bg-white/10"
                  >
                    {hero.secondaryCtaText}
                  </a>
                </div>
              </motion.div>

              <motion.div variants={fadeUp} className="group overflow-hidden rounded-[24px] border border-brand-100/30 bg-black/15">
                <SmartImage
                  src={hero.image}
                  alt="Premium dry fruits assortment"
                  className="h-64 w-full object-cover transition duration-700 group-hover:scale-110 sm:h-80"
                />
              </motion.div>
            </div>
          </div>
        </motion.section>
      )}

      {/* Categories */}
      {visibility.categories && (
        <motion.section
          aria-labelledby="home-categories-heading"
          className="space-y-4"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <motion.div variants={fadeUp} className="flex items-end justify-between gap-3">
            <h2 id="home-categories-heading" className="text-3xl font-semibold text-brand-900 sm:text-4xl">
              Luxury Categories
            </h2>
            <Link to="/products" className="text-sm font-semibold text-brand-700 transition hover:text-brand-800">
              View All
            </Link>
          </motion.div>
          <motion.div variants={fadeUp} className="category-slider flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
            {loadingProducts
              ? Array.from({ length: 4 }).map((_, index) => (
                  <div key={`category-skeleton-${index}`} className="premium-shell min-w-[68%] rounded-[24px] p-3 sm:min-w-[45%] lg:min-w-[28%]">
                    <div className="skeleton-shimmer h-44 rounded-2xl" />
                    <div className="skeleton-shimmer mt-3 h-6 w-2/3 rounded-full" />
                  </div>
                ))
              : categories.map((category) => (
                  <Link
                    key={category.key}
                    to={`/products?category=${encodeURIComponent(category.name)}`}
                    aria-label={`Shop ${category.name}`}
                    className="premium-shell group block min-w-[68%] snap-start overflow-hidden rounded-[24px] p-3 transition hover:-translate-y-1 hover:shadow-lg sm:min-w-[45%] lg:min-w-[28%]"
                  >
                    <div className="overflow-hidden rounded-2xl">
                      <SmartImage
                        src={category.image}
                        alt={category.name}
                        className="h-44 w-full object-cover transition duration-500 group-hover:scale-110"
                      />
                    </div>
                    <p className="p-3 text-xl font-semibold text-brand-900">{category.name}</p>
                  </Link>
                ))}
          </motion.div>
          {!loadingProducts && productsError ? (
            <div className="rounded-[24px] border border-rose-200 bg-rose-50 px-4 py-5 text-sm font-medium text-rose-700">
              {productsError}
            </div>
          ) : null}
          {!loadingProducts && !productsError && categories.length === 0 ? (
            <div className="rounded-[24px] border border-brand-100 bg-brand-50/70 px-4 py-5 text-sm text-stone-600">
              No product categories are available yet.
            </div>
          ) : null}
        </motion.section>
      )}

      {/* Featured products */}
      {visibility.featuredProducts && (
        <motion.section
          aria-labelledby="home-featured-heading"
          className="space-y-4"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <motion.h2 id="home-featured-heading" variants={fadeUp} className="text-3xl font-semibold text-brand-900 sm:text-4xl">
            Featured Selections
          </motion.h2>
          <motion.div variants={staggerContainer} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {loadingProducts
              ? Array.from({ length: 4 }).map((_, index) => <SkeletonCard key={`skeleton-${index}`} />)
              : featuredProducts.map((product, index) => (
                  <ProductCard key={product._id || product.name} product={product} index={index} animation={fadeUp} />
                ))}
          </motion.div>
          {!loadingProducts && productsError ? (
            <div className="rounded-[24px] border border-rose-200 bg-rose-50 px-4 py-5 text-sm font-medium text-rose-700">
              {productsError}
            </div>
          ) : null}
          {!loadingProducts && !productsError && featuredProducts.length === 0 ? (
            <div className="rounded-[24px] border border-brand-100 bg-brand-50/70 px-4 py-5 text-sm text-stone-600">
              No products are available right now.
            </div>
          ) : null}
        </motion.section>
      )}

      {/* Offers */}
      {visibility.offers && (
        <motion.section
          id="offers"
          className="space-y-4"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <motion.h2 variants={fadeUp} className="text-3xl font-semibold text-brand-900 sm:text-4xl">
            Exclusive Offers
          </motion.h2>
          <motion.div variants={staggerContainer} className="grid gap-4 sm:grid-cols-2">
            <motion.article variants={fadeUp} className="premium-shell rounded-[24px] bg-gradient-to-br from-[#fff9ef] to-[#f7e6cb] p-6">
              <span className="rounded-full border border-brand-300 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-brand-700">
                Limited
              </span>
              <h3 className="mt-4 text-2xl font-semibold text-brand-900">Festive Gift Trunk</h3>
              <p className="mt-2 text-sm text-stone-700">Curated 6-jar hamper in handcrafted rigid box.</p>
            </motion.article>
            <motion.article variants={fadeUp} className="premium-shell rounded-[24px] bg-gradient-to-br from-[#fff9ef] to-[#f7e6cb] p-6">
              <span className="rounded-full border border-brand-300 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-brand-700">
                Best Value
              </span>
              <h3 className="mt-4 text-2xl font-semibold text-brand-900">Wellness Morning Combo</h3>
              <p className="mt-2 text-sm text-stone-700">Almond + walnut + raisins bundle with 15% intro savings.</p>
            </motion.article>
          </motion.div>
        </motion.section>
      )}

      {/* Testimonials */}
      {visibility.testimonials && (
        <motion.section
          aria-labelledby="home-reviews-heading"
          className="space-y-4"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          <motion.h2 id="home-reviews-heading" variants={fadeUp} className="text-3xl font-semibold text-brand-900 sm:text-4xl">
            Customer Reviews
          </motion.h2>
          <motion.div
            variants={fadeUp}
            className="overflow-hidden rounded-[24px] border border-white/70 bg-white/85 p-5 shadow-premium sm:p-8"
            aria-live="polite"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeReview?.id || activeReview?.userName}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35 }}
              >
                {activeReview?.rating && (
                  <div className="mb-3 flex gap-0.5 text-xl text-amber-400">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <span key={s} className={s <= activeReview.rating ? '' : 'opacity-20'}>
                        ★
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-lg leading-relaxed text-stone-700 sm:text-xl">"{activeReview?.comment}"</p>
                <p className="mt-5 text-base font-semibold text-brand-900">{activeReview?.userName}</p>
                {activeReview?.role && (
                  <p className="text-sm text-brand-700">{activeReview.role}</p>
                )}
                {activeReview?.productId && activeReview?.productName && (
                  <Link
                    to={`/product/${activeReview.productId}`}
                    className="mt-1 inline-block text-sm text-brand-600 hover:underline"
                  >
                    {activeReview.productName}
                  </Link>
                )}
              </motion.div>
            </AnimatePresence>
            <div className="mt-6 flex gap-2">
              {displayReviews.map((review, index) => (
                <button
                  key={review.id || review.userName || index}
                  type="button"
                  aria-label={`Show review ${index + 1}`}
                  onClick={() => setReviewIndex(index)}
                  className={`h-2.5 rounded-full transition-all ${
                    reviewIndex === index ? 'w-8 bg-brand-700' : 'w-2.5 bg-brand-300'
                  }`}
                />
              ))}
            </div>
          </motion.div>
        </motion.section>
      )}

      {/* Trust badges */}
      <motion.section
        className="grid grid-cols-2 gap-3 rounded-[24px] border border-white/70 bg-white/80 p-4 shadow-premium sm:grid-cols-4 sm:gap-4 sm:p-6"
        variants={staggerContainer}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, amount: 0.2 }}
      >
        {trustBadges.map((badge) => (
          <motion.div key={badge} variants={fadeUp} className="rounded-2xl bg-brand-50 px-3 py-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 sm:text-sm">{badge}</p>
          </motion.div>
        ))}
      </motion.section>
    </div>
  );
}

export default HomePage;
