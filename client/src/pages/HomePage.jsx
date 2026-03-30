import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import ProductCard from '../components/cards/ProductCard.jsx';
import SmartImage from '../components/common/SmartImage.jsx';
import SkeletonCard from '../components/loaders/SkeletonCard.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { hero, offers, reviews, trustBadges } from '../data/homeContent.js';
import { listProducts } from '../services/products/productsApi.js';

function HomePage() {
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [reviewIndex, setReviewIndex] = useState(0);

  useEffect(() => {
    let mounted = true;

    async function fetchProducts() {
      setLoadingProducts(true);
      setProductsError('');

      try {
        const data = await listProducts();
        if (!mounted) return;
        setProducts(Array.isArray(data) ? data : []);
      } catch (_error) {
        if (!mounted) return;
        setProducts([]);
        setProductsError('We could not load products right now.');
      } finally {
        if (mounted) {
          setLoadingProducts(false);
        }
      }
    }

    fetchProducts();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setReviewIndex((current) => (current + 1) % reviews.length);
    }, 4200);

    return () => clearInterval(intervalId);
  }, []);

  const activeReview = useMemo(() => reviews[reviewIndex], [reviewIndex]);
  const categories = useMemo(() => {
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
  }, [products]);
  const featuredProducts = useMemo(() => {
    const featured = products.filter((product) => product.featured);
    return featured.length > 0 ? featured.slice(0, 4) : products.slice(0, 4);
  }, [products]);

  return (
    <div className="space-y-12 pb-24 sm:space-y-16">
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
                {hero.cta}
              </Link>
              <a
                href="#offers"
                className="rounded-full border border-brand-100/30 bg-transparent px-5 py-2.5 text-sm font-semibold text-brand-100 transition hover:bg-white/10"
              >
                {hero.secondaryCta}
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
            <article
              key={category.key}
              className="premium-shell group min-w-[68%] snap-start overflow-hidden rounded-[24px] p-3 sm:min-w-[45%] lg:min-w-[28%]"
            >
              <div className="overflow-hidden rounded-2xl">
                <SmartImage
                  src={category.image}
                  alt={category.name}
                  className="h-44 w-full object-cover transition duration-500 group-hover:scale-110"
                />
              </div>
              <p className="p-3 text-xl font-semibold text-brand-900">{category.name}</p>
            </article>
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
          {offers.map((offer) => (
            <motion.article
              key={offer.title}
              variants={fadeUp}
              className="premium-shell rounded-[24px] bg-gradient-to-br from-[#fff9ef] to-[#f7e6cb] p-6"
            >
              <span className="rounded-full border border-brand-300 bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-brand-700">
                {offer.badge}
              </span>
              <h3 className="mt-4 text-2xl font-semibold text-brand-900">{offer.title}</h3>
              <p className="mt-2 text-sm text-stone-700">{offer.description}</p>
            </motion.article>
          ))}
        </motion.div>
      </motion.section>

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
              key={activeReview.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.35 }}
            >
              <p className="text-lg leading-relaxed text-stone-700 sm:text-xl">"{activeReview.quote}"</p>
              <p className="mt-5 text-base font-semibold text-brand-900">{activeReview.name}</p>
              <p className="text-sm text-brand-700">{activeReview.role}</p>
            </motion.div>
          </AnimatePresence>
          <div className="mt-6 flex gap-2">
            {reviews.map((review, index) => (
              <button
                key={review.name}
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
