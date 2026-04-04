import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useCart } from '../../contexts/CartContext.jsx';

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : '₹0';
}

function CartDrawer({ isOpen, onClose }) {
  const { items, itemCount, subtotal, updateQuantity, removeFromCart } = useCart();

  const handleQuantityDelta = (id, currentQuantity, delta) => {
    updateQuantity(id, currentQuantity + delta);
  };

  return (
    <AnimatePresence>
      {isOpen ? (
        <>
          <motion.button
            type="button"
            aria-label="Close cart drawer"
            className="fixed inset-0 z-30 bg-stone-950/45 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />

          <motion.aside
            className="fixed right-0 top-0 z-40 flex h-full w-full max-w-md flex-col border-l border-white/60 bg-[#fffaf0] shadow-premium"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 290, damping: 28, mass: 0.9 }}
          >
            <div className="flex items-center justify-between border-b border-brand-100 px-4 pb-4 pt-5 sm:px-5">
              <div>
                <h3 className="text-2xl font-semibold text-brand-900">Your Cart</h3>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-700">{itemCount} items</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-full border border-brand-200 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-brand-800"
              >
                Close
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
              {items.length === 0 ? (
                <div className="rounded-[18px] border border-brand-100 bg-brand-50/75 p-5 text-center">
                  <p className="text-lg font-semibold text-brand-900">Your cart is empty</p>
                  <p className="mt-1 text-sm text-brand-700">Add premium products to start checkout.</p>
                  <Link
                    to="/products"
                    onClick={onClose}
                    className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    Explore Products
                  </Link>
                </div>
              ) : (
                items.map((item) => (
                  <article key={item.id} className="rounded-[18px] border border-brand-100 bg-brand-50/75 p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate pr-1 text-sm font-semibold text-brand-900">{item.name}</p>
                        <p className="text-xs text-brand-700">{item.note}</p>
                      </div>
                      <p className="whitespace-nowrap text-sm font-semibold text-brand-900">{formatCurrency(item.price)}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="flex items-center rounded-full border border-brand-200 bg-white/90 p-1">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.name}`}
                          onClick={() => handleQuantityDelta(item.id, item.quantity, -1)}
                          className="h-11 w-11 rounded-full text-xl font-semibold text-brand-800 transition active:scale-95"
                        >
                          -
                        </button>
                        <span className="min-w-9 text-center text-base font-semibold text-brand-900">{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.name}`}
                          onClick={() => handleQuantityDelta(item.id, item.quantity, 1)}
                          className="h-11 w-11 rounded-full text-xl font-semibold text-brand-800 transition active:scale-95"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="min-h-11 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-rose-700 transition hover:bg-rose-100"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="mt-2 flex justify-end">
                      <p className="text-sm font-semibold text-brand-900">Line Total: {formatCurrency(item.price * item.quantity)}</p>
                    </div>
                  </article>
                ))
              )}
            </div>

            <div className="sticky bottom-0 space-y-3 border-t border-brand-100 bg-[#fffaf0] px-4 pb-[calc(1.1rem+env(safe-area-inset-bottom))] pt-4 sm:px-5 sm:pb-5">
              <div className="flex items-center justify-between rounded-2xl bg-white/80 px-4 py-3">
                <p className="text-sm font-semibold uppercase tracking-[0.12em] text-brand-700">Subtotal</p>
                <p className="text-xl font-semibold text-brand-900">{formatCurrency(subtotal)}</p>
              </div>

              <Link
                to="/checkout"
                onClick={onClose}
                className="inline-flex min-h-14 w-full items-center justify-center rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white transition active:scale-[0.98]"
              >
                Proceed to Checkout
              </Link>

              <Link
                to="/cart"
                onClick={onClose}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-brand-200 bg-white px-5 py-2.5 text-sm font-semibold text-brand-800 transition"
              >
                View Full Cart
              </Link>
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}

export default CartDrawer;
