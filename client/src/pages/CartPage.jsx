import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useCart } from '../contexts/CartContext.jsx';
import SmartImage from '../components/common/SmartImage.jsx';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';

const DELIVERY_FEE = 99;
const FREE_DELIVERY_THRESHOLD = 1000;

function CartPage() {
  const { items, itemCount, subtotal, updateQuantity, removeFromCart, clearCart } = useCart();

  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const total = subtotal + deliveryFee;

  if (items.length === 0) {
    return (
      <motion.section
        className="flex min-h-[55vh] flex-col items-center justify-center gap-5 pb-24 text-center"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-6xl select-none" aria-hidden="true">🛒</p>
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-brand-900">Your cart is empty</h1>
          <p className="text-sm text-stone-500">Add some premium dry fruits to get started.</p>
        </div>
        <Link
          to="/products"
          className="rounded-full bg-brand-800 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
        >
          Browse Products
        </Link>
      </motion.section>
    );
  }

  return (
    <motion.section
      className="space-y-6 pb-24"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      {/* Header */}
      <motion.header variants={fadeUp} className="flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">
            {itemCount} item{itemCount !== 1 ? 's' : ''}
          </p>
          <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Your Cart</h1>
        </div>
        <button
          type="button"
          onClick={clearCart}
          aria-label="Clear all items from cart"
          className="rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
        >
          Clear All
        </button>
      </motion.header>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.6fr]">
        {/* Item list */}
        <motion.ul variants={staggerContainer} className="space-y-3" aria-label="Cart items">
          {items.map((item) => (
            <motion.li
              key={item.id}
              variants={fadeUp}
              layout
              className="flex gap-4 rounded-[20px] border border-white/80 bg-white/90 p-4 shadow-premium"
            >
              {/* Thumbnail */}
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl">
                <SmartImage
                  src={item.image}
                  alt={item.name}
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Details */}
              <div className="flex flex-1 flex-col justify-between gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    {item.category && (
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-600">
                        {item.category}
                      </p>
                    )}
                    <h3 className="text-base font-semibold leading-tight text-brand-900">{item.name}</h3>
                    {item.weight && <p className="text-xs text-stone-500">{item.weight}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.id)}
                    aria-label={`Remove ${item.name} from cart`}
                    className="shrink-0 rounded-full p-1.5 text-stone-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path strokeLinecap="round" d="M5 5l10 10M15 5L5 15" />
                    </svg>
                  </button>
                </div>

                {/* Qty + price row */}
                <div className="flex items-center justify-between gap-3">
                  <div
                    role="group"
                    aria-label={`Quantity for ${item.name}`}
                    className="flex items-center rounded-full border border-brand-200 bg-brand-50/80"
                  >
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={item.quantity <= 1}
                      onClick={() => updateQuantity(item.id, item.quantity - 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-brand-800 transition hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      −
                    </button>
                    <span
                      className="min-w-[2rem] text-center text-sm font-semibold text-brand-900"
                      aria-label={`Quantity: ${item.quantity}`}
                    >
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={item.quantity >= 20}
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-brand-800 transition hover:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <p className="font-bold text-brand-900">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </motion.li>
          ))}
        </motion.ul>

        {/* Order summary */}
        <motion.aside
          variants={fadeUp}
          aria-label="Order summary"
          className="h-fit space-y-4 rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium lg:sticky lg:top-24"
        >
          <h2 className="text-xl font-semibold text-brand-900">Order Summary</h2>

          <dl className="space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <dt>Subtotal ({itemCount} items)</dt>
              <dd>₹{subtotal.toLocaleString('en-IN')}</dd>
            </div>
            <div className="flex justify-between text-stone-600">
              <dt>Delivery</dt>
              <dd>
                {deliveryFee === 0 ? (
                  <span className="font-semibold text-emerald-600">FREE</span>
                ) : (
                  `₹${deliveryFee}`
                )}
              </dd>
            </div>
            {subtotal < FREE_DELIVERY_THRESHOLD && (
              <p className="text-xs text-stone-400">
                Add ₹{(FREE_DELIVERY_THRESHOLD - subtotal).toLocaleString('en-IN')} more for free delivery
              </p>
            )}
            <div className="h-px bg-brand-100" role="separator" />
            <div className="flex justify-between text-base font-bold text-brand-900">
              <dt>Total</dt>
              <dd>₹{total.toLocaleString('en-IN')}</dd>
            </div>
          </dl>

          <Link
            to="/checkout"
            className="flex min-h-[50px] w-full items-center justify-center rounded-full bg-brand-800 px-5 text-sm font-semibold text-white transition hover:bg-brand-900"
          >
            Proceed to Checkout →
          </Link>
          <Link
            to="/products"
            className="flex items-center justify-center rounded-full border border-brand-200 py-2.5 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
          >
            Continue Shopping
          </Link>
        </motion.aside>
      </div>
    </motion.section>
  );
}

export default CartPage;
