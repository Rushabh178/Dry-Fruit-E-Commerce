import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const containerVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } }
};
const item = {
  hidden: { opacity: 0, y: 18 },
  show:   { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 220, damping: 24 } }
};

const COMMON_REASONS = {
  BAD_REQUEST_ERROR: 'Your bank declined the request.',
  GATEWAY_ERROR:     'Payment gateway error. Please retry.',
  SERVER_ERROR:      'Server issue at payment processor. Try again shortly.',
  CHECKSUM_ERROR:    'Security check failed. Please contact support.',
};

export default function PaymentFailure() {
  const location  = useLocation();
  const navigate  = useNavigate();
  const state     = location.state;

  const rawReason = state?.reason ?? 'Your payment could not be completed.';
  const reason    = COMMON_REASONS[state?.code] ?? rawReason;
  const orderId   = state?.razorpayOrderId;

  return (
    <motion.section
      className="flex min-h-[70vh] flex-col items-center justify-center px-4 pb-28 text-center"
      variants={containerVariants}
      initial="hidden"
      animate="show"
    >
      {/* X ring */}
      <motion.div
        variants={item}
        className="relative mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.30)]"
      >
        <motion.svg
          viewBox="0 0 40 40"
          className="h-12 w-12 stroke-white"
          fill="none"
          strokeWidth={3.5}
          strokeLinecap="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.45, ease: 'easeOut' }}
        >
          {/* Draw X as two paths */}
          <motion.line x1="11" y1="11" x2="29" y2="29" />
          <motion.line x1="29" y1="11" x2="11" y2="29" />
        </motion.svg>
        <span className="absolute inset-0 animate-ping rounded-full bg-rose-400 opacity-20" />
      </motion.div>

      <motion.p variants={item} className="text-xs font-semibold uppercase tracking-[0.16em] text-rose-600">
        Payment Failed
      </motion.p>

      <motion.h1 variants={item} className="mt-2 text-3xl font-semibold text-brand-900 sm:text-4xl">
        Oops! Something went wrong
      </motion.h1>

      <motion.p variants={item} className="mt-3 max-w-sm text-sm text-stone-500">
        {reason}
      </motion.p>

      {orderId && (
        <motion.p variants={item} className="mt-2 font-mono text-xs text-stone-400">
          Reference: {orderId}
        </motion.p>
      )}

      {/* Helper tips */}
      <motion.div
        variants={item}
        className="mt-6 w-full max-w-sm rounded-[20px] border border-brand-100 bg-white/90 p-5 text-left shadow-premium"
      >
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-600">
          What you can do
        </p>
        <ul className="space-y-2 text-sm text-stone-600">
          {[
            'Check your card/UPI balance and try again.',
            'Ensure your card supports online transactions.',
            'Try a different payment method.',
            'If the amount was deducted, it will be refunded within 5-7 business days.'
          ].map((tip) => (
            <li key={tip} className="flex gap-2">
              <span className="mt-0.5 shrink-0 text-brand-400">›</span>
              {tip}
            </li>
          ))}
        </ul>
      </motion.div>

      {/* CTAs */}
      <motion.div variants={item} className="mt-7 flex flex-col gap-3 sm:flex-row">
        <button
          onClick={() => navigate(state?.retryPath || '/checkout', { replace: true })}
          className="inline-flex h-12 items-center justify-center rounded-full bg-brand-800 px-7 text-sm font-semibold text-white transition hover:bg-brand-900"
        >
          Try Again
        </button>
        <Link
          to="/products"
          className="inline-flex h-12 items-center justify-center rounded-full border border-brand-200 bg-white px-7 text-sm font-semibold text-brand-900 transition hover:bg-brand-50"
        >
          Back to Shop
        </Link>
      </motion.div>

      <motion.p variants={item} className="mt-6 text-xs text-stone-400">
        Need help?{' '}
        <a href="mailto:support@nutrigold.in" className="underline hover:text-brand-700">
          Contact support
        </a>
      </motion.p>
    </motion.section>
  );
}
