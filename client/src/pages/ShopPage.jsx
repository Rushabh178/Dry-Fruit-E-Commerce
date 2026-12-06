import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import ProductCard from '../components/cards/ProductCard.jsx';
import SkeletonCard from '../components/loaders/SkeletonCard.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { listProducts } from '../services/products/productsApi.js';

function ShopPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const activeFilter = searchParams.get('category') || 'All';
  const setActiveFilter = (cat) => {
    if (cat === 'All') setSearchParams({}, { replace: true });
    else setSearchParams({ category: cat }, { replace: true });
  };

  useEffect(() => {
    let mounted = true;

    async function fetchProducts() {
      setLoading(true);
      setError('');

      try {
        const data = await listProducts();
        if (!mounted) return;
        setProducts(Array.isArray(data) ? data : []);
      } catch (_error) {
        if (!mounted) return;
        setProducts([]);
        setError('Unable to load products right now. Please try again.');
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    fetchProducts();

    return () => {
      mounted = false;
    };
  }, []);

  const categories = ['All', ...new Set(products.map((product) => product.category).filter(Boolean))];

  const filtered =
    activeFilter === 'All'
      ? products
      : products.filter((product) => product.category === activeFilter);

  return (
    <motion.section
      className="space-y-6 pb-20"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      <motion.header variants={fadeUp} className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Collection</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Shop Premium</h1>
      </motion.header>

      {/* Category filter */}
      <motion.div
        variants={fadeUp}
        className="flex gap-2 overflow-x-auto pb-1 category-slider"
        role="group"
        aria-label="Filter by category"
      >
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveFilter(cat)}
            aria-pressed={activeFilter === cat}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
              activeFilter === cat
                ? 'border-brand-300 bg-brand-800 text-white'
                : 'border-brand-200 bg-white/80 text-stone-700 hover:border-brand-300 hover:bg-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </motion.div>

      {/* Product grid */}
      <div
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-live="polite"
        aria-label={loading ? 'Loading products' : `${filtered.length} products`}
      >
        {loading
          ? Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
          : filtered.map((product, index) => (
              <motion.div key={product._id || product.name} variants={fadeUp}>
                <ProductCard product={product} index={index} animation={fadeUp} />
              </motion.div>
            ))}
      </div>

      {!loading && error && (
        <div className="rounded-[24px] border border-rose-200 bg-rose-50 px-4 py-5 text-center text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <p className="py-8 text-center text-sm text-stone-500">
          No products found in this category.
        </p>
      )}
    </motion.section>
  );
}

export default ShopPage;
