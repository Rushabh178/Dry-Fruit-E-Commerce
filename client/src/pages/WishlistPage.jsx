import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useCart } from '../contexts/CartContext.jsx';
import { useWishlist } from '../contexts/WishlistContext.jsx';
import SmartImage from '../components/common/SmartImage.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';

function WishlistPage() {
  const { addToCart } = useCart();
  const { items, itemCount, removeFromWishlist, clearWishlist } = useWishlist();

  const handleMoveToCart = (item) => {
    addToCart(item, 1);
    removeFromWishlist(item.id);
    toast.success(`${item.name} moved to cart`);
  };

  return (
    <motion.section
      initial="hidden"
      animate="show"
      variants={staggerContainer}
      className="space-y-5 pb-24"
    >
      <motion.header variants={fadeUp} className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Saved for later</p>
          <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Wishlist</h1>
          <p className="text-sm text-stone-600">
            {itemCount} saved item{itemCount !== 1 ? 's' : ''} ready whenever you are.
          </p>
        </div>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={clearWishlist}
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-rose-200 bg-white px-5 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            Clear Wishlist
          </button>
        ) : null}
      </motion.header>

      {items.length === 0 ? (
        <motion.div
          variants={fadeUp}
          className="rounded-[28px] border border-white/80 bg-white/85 p-6 shadow-premium sm:p-8"
        >
          <div className="mx-auto flex max-w-md flex-col items-center text-center">
            <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-50 to-rose-100 text-rose-500 ring-1 ring-rose-200">
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden="true">
                <path d="M12 20.5 4.8 13.6a4.7 4.7 0 0 1 6.7-6.5L12 7.6l.5-.5a4.7 4.7 0 0 1 6.7 6.5Z" />
              </svg>
            </div>
            <h2 className="text-2xl font-semibold text-brand-900">Nothing saved yet</h2>
            <p className="mt-2 text-sm text-stone-700">
              Tap the heart on any product card to build a curated shortlist that stays with you across sessions.
            </p>
          </div>
          <Link
            to="/products"
            className="mx-auto mt-5 inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Explore Shop
          </Link>
        </motion.div>
      ) : (
        <motion.div variants={staggerContainer} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <motion.article
              key={item.id}
              variants={fadeUp}
              layout
              className="group overflow-hidden rounded-[26px] border border-white/80 bg-white/88 p-3 shadow-premium"
            >
              <div className="relative overflow-hidden rounded-[22px]">
                <SmartImage
                  src={item.image}
                  alt={item.name}
                  className="h-52 w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <button
                  type="button"
                  onClick={() => removeFromWishlist(item.id)}
                  aria-label={`Remove ${item.name} from wishlist`}
                  className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-rose-500 shadow-lg backdrop-blur transition hover:scale-105"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
                    <path d="M12 20.5 4.8 13.6a4.7 4.7 0 0 1 6.7-6.5L12 7.6l.5-.5a4.7 4.7 0 0 1 6.7 6.5Z" />
                  </svg>
                </button>
              </div>

              <div className="space-y-2 px-1 pb-1 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">{item.category}</p>
                <h2 className="text-xl font-semibold leading-tight text-brand-900">{item.name}</h2>
                {item.weight ? <p className="text-sm text-stone-500">{item.weight}</p> : null}

                <div className="flex items-end gap-2">
                  {item.price ? <p className="text-xl font-semibold text-brand-900">{item.price}</p> : null}
                  {item.originalPrice ? <p className="text-sm text-stone-400 line-through">{item.originalPrice}</p> : null}
                </div>

                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => handleMoveToCart(item)}
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
                  >
                    Move to Cart
                  </button>
                  <Link
                    to="/products"
                    className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-800 transition hover:bg-brand-100"
                  >
                    Keep Browsing
                  </Link>
                </div>
              </div>
            </motion.article>
          ))}
        </motion.div>
      )}
    </motion.section>
  );
}

export default WishlistPage;
