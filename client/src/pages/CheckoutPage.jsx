import { useMemo, useReducer, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { validateCoupon } from '../services/coupons/couponApi.js';
import {
  createRazorpayOrder,
  loadRazorpayScript,
  reportRazorpayFailure,
  verifyRazorpayPayment
} from '../services/payments/razorpay.js';
import { useCart } from '../contexts/CartContext.jsx';

// ── Address form ─────────────────────────────────────────────────────────────

const INITIAL_FORM = {
  firstName: '',
  lastName: '',
  phone: '',
  city: '',
  state: '',
  pincode: '',
  street: ''
};

function formReducer(state, action) {
  return { ...state, [action.field]: action.value };
}

function validateForm(form) {
  const required = ['firstName', 'lastName', 'phone', 'city', 'state', 'pincode', 'street'];
  for (const key of required) {
    if (!form[key]?.trim()) {
      return `Please fill in: ${key.replace(/([A-Z])/g, ' $1').toLowerCase()}`;
    }
  }
  if (!/^\d{10}$/.test(form.phone.replace(/\s/g, ''))) {
    return 'Enter a valid 10-digit phone number.';
  }
  if (!/^\d{6}$/.test(form.pincode.trim())) {
    return 'Enter a valid 6-digit PIN code.';
  }
  return null;
}

const DELIVERY_FEE = 99;
const FREE_DELIVERY_THRESHOLD = 1000;

const deliverySlots = [
  'Tomorrow 8AM – 11AM',
  'Tomorrow 12PM – 3PM',
  'Tomorrow 4PM – 7PM'
];

// ── Component ─────────────────────────────────────────────────────────────────

function CheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotal, clearCart } = useCart();

  const [form, dispatchForm] = useReducer(formReducer, INITIAL_FORM);
  const [deliverySlot, setDeliverySlot] = useState(0);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponApplying, setCouponApplying] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [formError, setFormError] = useState('');

  const deliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
  const totalAmount = useMemo(
    () => Math.max(0, subtotal + deliveryFee - couponDiscount),
    [subtotal, deliveryFee, couponDiscount]
  );

  function setField(field) {
    return (e) => {
      dispatchForm({ field, value: e.target.value });
      if (formError) setFormError('');
    };
  }

  const applyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCouponApplying(true);
    try {
      const data = await validateCoupon(couponCode.trim(), subtotal + deliveryFee);
      setCouponDiscount(data.discount || 0);
      toast.success(`${data.code} applied — saved ₹${data.discount}`);
    } catch (error) {
      setCouponDiscount(0);
      toast.error(error?.response?.data?.message || 'Invalid coupon code');
    } finally {
      setCouponApplying(false);
    }
  };

  const handlePayment = async () => {
    // Validate form first
    const validationError = validateForm(form);
    if (validationError) {
      setFormError(validationError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (items.length === 0) {
      toast.error('Your cart is empty.');
      return;
    }

    if (isPaying) return;
    setIsPaying(true);
    setFormError('');

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error('Could not load Razorpay checkout. Check your connection and try again.');
      }

      const order = await createRazorpayOrder({
        amount: totalAmount,
        currency: 'INR'
      });

      const razorpayKey = import.meta.env.VITE_RAZORPAY_KEY_ID || order.keyId;
      if (!razorpayKey) {
        throw new Error('Razorpay key not configured. Contact support.');
      }

      const rzp = new window.Razorpay({
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'NutriGold Dry Fruits',
        description: `${items.length} item${items.length !== 1 ? 's' : ''} — Premium dry fruits`,
        prefill: {
          name: `${form.firstName} ${form.lastName}`.trim(),
          contact: form.phone
        },
        notes: {
          address: `${form.street}, ${form.city}, ${form.state} – ${form.pincode}`,
          deliverySlot: deliverySlots[deliverySlot]
        },
        handler: async (response) => {
          try {
            const verified = await verifyRazorpayPayment(response);
            clearCart();
            navigate('/payment/success', {
              replace: true,
              state: {
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                amount: totalAmount,
                itemCount: items.length,
                recordId: verified?.recordId
              }
            });
          } catch (_verifyError) {
            toast.error('Payment received but verification failed. Please contact support with your payment ID.');
            setIsPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
            toast('Payment cancelled.', { icon: 'ℹ️' });
          }
        },
        theme: { color: '#6f4724' }
      });

      rzp.on('payment.failed', async (response) => {
        const errorDesc = response?.error?.description || 'Payment failed. Please retry.';
        setIsPaying(false);
        toast.error(errorDesc);

        try {
          await reportRazorpayFailure({
            reason: response?.error?.reason || 'payment_failed',
            metadata: response?.error ?? null
          });
        } catch (_) { /* non-critical */ }

        navigate('/payment/failure', {
          state: {
            reason: errorDesc,
            code: response?.error?.code,
            razorpayOrderId: response?.error?.metadata?.order_id
          }
        });
      });

      rzp.open();
    } catch (error) {
      setIsPaying(false);
      toast.error(error.message || 'Unable to start payment.');
      setFormError(error.message || 'Unable to start payment. Please try again.');
    }
  };

  // ── Empty cart guard ──
  if (items.length === 0) {
    return (
      <motion.section
        className="flex min-h-[50vh] flex-col items-center justify-center gap-5 pb-24 text-center"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <p className="text-5xl">🛒</p>
        <h1 className="text-2xl font-semibold text-brand-900">Your cart is empty</h1>
        <p className="text-sm text-stone-500">Add some items before checking out.</p>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('/products')}
          className="rounded-full bg-brand-800 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
        >
          Browse Products
        </motion.button>
      </motion.section>
    );
  }

  return (
    <motion.section
      className="space-y-6 pb-28"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={fadeUp} className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Secure Checkout</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Complete Your Order</h1>
      </motion.div>

      {formError && (
        <motion.p
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700"
          role="alert"
        >
          {formError}
        </motion.p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        {/* ── Left column: address + delivery ── */}
        <div className="space-y-4">
          {/* Address */}
          <motion.article
            variants={fadeUp}
            className="rounded-[24px] border border-white/80 bg-white/85 p-4 shadow-premium sm:p-6"
          >
            <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Delivery Address</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { label: 'First Name', field: 'firstName', type: 'text' },
                { label: 'Last Name',  field: 'lastName',  type: 'text' },
                { label: 'Phone',      field: 'phone',     type: 'tel'  },
                { label: 'City',       field: 'city',      type: 'text' },
                { label: 'State',      field: 'state',     type: 'text' },
                { label: 'PIN Code',   field: 'pincode',   type: 'text' }
              ].map(({ label, field, type }) => (
                <label key={field} className="space-y-1 text-sm font-medium text-stone-700">
                  <span>{label} <span className="text-rose-500">*</span></span>
                  <input
                    type={type}
                    value={form[field]}
                    onChange={setField(field)}
                    placeholder={label}
                    autoComplete={field === 'phone' ? 'tel' : 'off'}
                    className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                  />
                </label>
              ))}
            </div>
            <label className="mt-3 block space-y-1 text-sm font-medium text-stone-700">
              <span>Street / Landmark <span className="text-rose-500">*</span></span>
              <textarea
                rows={3}
                value={form.street}
                onChange={setField('street')}
                placeholder="Flat / building, street, landmark"
                className="w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 py-2.5 text-sm text-brand-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
              />
            </label>
          </motion.article>

          {/* Delivery slot */}
          <motion.article
            variants={fadeUp}
            className="rounded-[24px] border border-white/80 bg-white/85 p-4 shadow-premium sm:p-6"
          >
            <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Delivery Slot</h2>
            <div className="mt-4 grid gap-2">
              {deliverySlots.map((slot, idx) => (
                <label
                  key={slot}
                  className={`flex min-h-12 cursor-pointer items-center justify-between rounded-2xl border px-4 transition ${
                    deliverySlot === idx
                      ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-300'
                      : 'border-brand-200 bg-brand-50/60'
                  }`}
                >
                  <span className="text-sm font-medium text-brand-900">{slot}</span>
                  <input
                    type="radio"
                    name="delivery-slot"
                    checked={deliverySlot === idx}
                    onChange={() => setDeliverySlot(idx)}
                    className="h-4 w-4 accent-brand-700"
                  />
                </label>
              ))}
            </div>
          </motion.article>
        </div>

        {/* ── Right column: order summary ── */}
        <motion.aside
          variants={fadeUp}
          className="h-fit space-y-4 rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6 lg:sticky lg:top-24"
        >
          <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">Order Summary</h2>

          {/* Cart items */}
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  {item.image && (
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-9 w-9 flex-shrink-0 rounded-xl object-cover"
                    />
                  )}
                  <span className="truncate text-stone-700">
                    {item.name} <span className="text-stone-400">×{item.quantity}</span>
                  </span>
                </div>
                <span className="shrink-0 font-semibold text-stone-800">
                  ₹{((item.price ?? 0) * item.quantity).toLocaleString('en-IN')}
                </span>
              </li>
            ))}
          </ul>

          <div className="h-px bg-brand-100" />

          {/* Totals */}
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-stone-600">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString('en-IN')}</span>
            </div>
            <div className="flex justify-between text-stone-600">
              <span>Delivery</span>
              <span>
                {deliveryFee === 0
                  ? <span className="font-semibold text-emerald-600">FREE</span>
                  : `₹${deliveryFee}`}
              </span>
            </div>
            {couponDiscount > 0 && (
              <div className="flex justify-between font-medium text-emerald-700">
                <span>Coupon ({couponCode})</span>
                <span>−₹{couponDiscount.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="h-px bg-brand-100" />
            <div className="flex justify-between text-base font-bold text-brand-900">
              <span>Total</span>
              <span>₹{totalAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* Coupon */}
          <div className="flex gap-2">
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && applyCoupon()}
              placeholder="Coupon code"
              className="h-11 flex-1 rounded-full border border-brand-200 bg-brand-50/60 px-4 text-sm uppercase tracking-wider outline-none transition focus:border-brand-400 focus:ring-1 focus:ring-brand-200"
            />
            <button
              type="button"
              onClick={applyCoupon}
              disabled={couponApplying || !couponCode.trim()}
              className="h-11 rounded-full border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-800 transition hover:bg-brand-50 disabled:opacity-60"
            >
              {couponApplying ? '…' : 'Apply'}
            </button>
          </div>

          {subtotal < FREE_DELIVERY_THRESHOLD && (
            <p className="text-center text-xs text-stone-400">
              Add ₹{(FREE_DELIVERY_THRESHOLD - subtotal).toLocaleString('en-IN')} more for free delivery
            </p>
          )}

          {/* Pay button */}
          <motion.button
            type="button"
            onClick={handlePayment}
            disabled={isPaying}
            whileHover={!isPaying ? { scale: 1.02 } : {}}
            whileTap={!isPaying ? { scale: 0.97 } : {}}
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-brand-800 px-5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isPaying ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Processing…
              </>
            ) : (
              <>
                <RazorpayLogo />
                Pay ₹{totalAmount.toLocaleString('en-IN')} securely
              </>
            )}
          </motion.button>

          <p className="text-center text-xs text-stone-400">
            🔒 Secured by Razorpay · PCI-DSS compliant
          </p>
        </motion.aside>
      </div>
    </motion.section>
  );
}

function RazorpayLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 17L8.5 3h3L8 13h4.5l-1.5 4H4z" fill="currentColor" opacity="0.7" />
      <path d="M10 17l4.5-6H11l4-8h5L15 13h3.5L14 21h-5l1-4z" fill="currentColor" />
    </svg>
  );
}

export default CheckoutPage;
