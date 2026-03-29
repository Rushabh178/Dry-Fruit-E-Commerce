import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useWishlist } from '../contexts/WishlistContext.jsx';
import SmartImage from '../components/common/SmartImage.jsx';

function WishlistPage() {
  const { items, removeFromWishlist } = useWishlist();

  return (
    <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 pb-20">
      <h1 className="text-3xl font-semibold text-brand-900">Wishlist</h1>
      {items.length === 0 ? (
        <div className="rounded-[24px] border border-white/80 bg-white/85 p-6 shadow-premium">
          <p className="text-sm text-stone-700">Your wishlist is empty. Save products you love to find them quickly.</p>
          <Link
            to="/products"
            className="mt-4 inline-flex rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Explore Shop
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article key={item.name} className="rounded-[24px] border border-white/80 bg-white/85 p-3 shadow-premium">
              <SmartImage src={item.image} alt={item.name} className="h-44 w-full rounded-2xl object-cover" />
              <h3 className="mt-3 text-xl font-semibold text-brand-900">{item.name}</h3>
              <p className="text-sm text-stone-700">{item.category}</p>
              <button
                type="button"
                onClick={() => removeFromWishlist(item.name)}
                className="mt-4 rounded-full border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800"
              >
                Remove
              </button>
            </article>
          ))}
        </div>
      )}
    </motion.section>
  );
}

export default WishlistPage;
