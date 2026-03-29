import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } }
};
const item = {
  hidden: { opacity: 0, y: 20 },
  show:   { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 220, damping: 22 } }
};

export default function PaymentSuccess() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state;

  // Guard: users shouldn't land here without state (e.g. direct navigation)
  useEffect(() => {
    if (!state?.razorpayPaymentId) {
      const timer = setTimeout(() => navigate('/', { replace: true }), 5000);
      return () => clearTimeout(timer);
    }
  }, [state, navigate]);

  const amount = state?.amount ?? 0;
  const paymentId = state?.razorpayPaymentId ?? '—';
  const orderId   = state?.razorpayOrderId   ?? '—';
  const itemCount = state?.itemCount         ?? 0;

  return (
    <motion.section
      className="flex min-h-[70vh] flex-col items-center justify-center px-4 pb-28 text-center"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* Checkmark ring */}
      <motion.div
        variants={item}
        className="relative mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500 shadow-[0_0_40px_rgba(16,185,129,0.35)]"
      >
        <motion.svg
          viewBox="0 0 40 40"
          className="h-12 w-12 stroke-white"
          fill="none"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 0.25, duration: 0.55, ease: 'easeOut' }}
        >
          <motion.path d="M8 20 L16 29 L32 12" />
        </motion.svg>

        {/* Pulse ring */}
        <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 opacity-20" />
      </motion.div>

      <motion.p variants={item} className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600">
        Payment Successful
      </motion.p>

      <motion.h1 variants={item} className="mt-2 text-3xl font-semibold text-brand-900 sm:text-4xl">
        Thank you for your order!
      </motion.h1>

      <motion.p variants={item} className="mt-2 text-sm text-stone-500">
        {itemCount > 0 && `${itemCount} item${itemCount !== 1 ? 's' : ''} · `}
        ₹{amount.toLocaleString('en-IN')} charged to your account.
      </motion.p>

      {/* Details card */}
      <motion.div
        variants={item}
        className="mt-6 w-full max-w-sm rounded-[24px] border border-brand-100 bg-white/90 p-5 shadow-premium text-left"
      >
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-600">
          Transaction Details
        </h2>
        <dl className="space-y-2.5 text-sm">
          <Row label="Payment ID" value={paymentId} mono />
          <Row label="Order ID"   value={orderId}   mono />
          <Row
            label="Amount Paid"
            value={`₹${amount.toLocaleString('en-IN')}`}
            bold
          />
          <Row label="Status" value="Captured" green />
        </dl>
      </motion.div>

      {/* CTAs */}
      <motion.div variants={item} className="mt-7 flex flex-col gap-3 sm:flex-row">
        <Link
          to="/orders"
          className="inline-flex h-12 items-center justify-center rounded-full bg-brand-800 px-7 text-sm font-semibold text-white transition hover:bg-brand-900"
        >
          Track My Order
        </Link>
        <Link
          to="/products"
          className="inline-flex h-12 items-center justify-center rounded-full border border-brand-200 bg-white px-7 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
        >
          Continue Shopping
        </Link>
      </motion.div>

      <motion.p variants={item} className="mt-6 text-xs text-stone-400">
        A confirmation will be sent to your registered email.
      </motion.p>
    </motion.section>
  );
}

function Row({ label, value, mono, bold, green }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-stone-500">{label}</dt>
      <dd
        className={[
          'text-right break-all',
          mono  && 'font-mono text-xs text-stone-700',
          bold  && 'font-bold text-brand-900',
          green && 'font-semibold text-emerald-600',
          !mono && !bold && !green && 'text-stone-700'
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {value}
      </dd>
    </div>
  );
}
