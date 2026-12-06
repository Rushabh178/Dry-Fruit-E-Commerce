import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import { useCart } from '../contexts/CartContext.jsx';
import { cancelOrder, getOrderTracking } from '../services/orders/ordersApi.js';

function toneByState(state) {
  if (state === 'done') return 'border-emerald-300 bg-emerald-500 text-emerald-500';
  if (state === 'active') return 'border-brand-600 bg-brand-800 text-brand-700';
  return 'border-stone-300 bg-white text-stone-300';
}

function getStatusTone(status) {
  if (status === 'Delivered' || status === 'Paid') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (status === 'Cancelled' || status === 'Payment Failed' || status === 'Payment Expired') {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  if (status === 'Out for Delivery') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }

  return 'border-brand-200 bg-brand-50 text-brand-700';
}

function formatAddressType(type) {
  if (type === 'office' || type === 'work') return 'Office';
  if (type === 'other') return 'Other';
  return 'Home';
}

function OrderTrackingPage() {
  const navigate = useNavigate();
  const { orderId = '' } = useParams();
  const { addToCart } = useCart();
  const [tracking, setTracking] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);

  const expectedDeliveryText = useMemo(() => {
    if (!tracking?.expectedDeliveryDate) {
      return 'Awaiting confirmation';
    }

    return new Date(tracking.expectedDeliveryDate).toLocaleDateString('en-IN', {
      dateStyle: 'full'
    });
  }, [tracking?.expectedDeliveryDate]);

  useEffect(() => {
    let mounted = true;
    const load = () =>
      getOrderTracking(orderId)
        .then((data) => mounted && setTracking(data))
        .catch(() => {
          if (mounted) setTracking((current) => current || { orderId, timeline: [], orderStatus: '' });
        })
        .finally(() => {
          if (mounted) setIsLoading(false);
        });

    load();
    // While the parcel is on its way, refresh so the delivery code appears without a manual reload.
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 20000);

    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [orderId]);

  const handleReorder = () => {
    const items = tracking?.items || [];
    if (items.length === 0) {
      toast.error('No items found to reorder.');
      return;
    }

    for (const item of items) {
      addToCart(
        {
          _id: item.productId,
          name: item.name,
          image: item.image,
          price: item.price,
          category: item.category
        },
        item.quantity
      );
    }

    toast.success('Items added to cart for reorder.');
    navigate('/cart');
  };

  const handleCancelOrder = async () => {
    setIsCancelling(true);
    try {
      const updatedTracking = await cancelOrder(orderId);
      setTracking(updatedTracking);
      toast.success('Order cancelled successfully.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to cancel order.');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 pb-24">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Live Tracking</p>
        <h1 className="text-3xl font-semibold text-brand-900">Order Timeline</h1>
        <p className="text-sm text-stone-700">Order #{String(tracking?.orderId || orderId).slice(-8).toUpperCase()}</p>
      </div>

      {!isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-[24px] border border-brand-100 bg-white p-4 shadow-premium">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">Delivery Status</p>
            <span className={`mt-3 inline-flex rounded-full border px-3 py-1.5 text-sm font-semibold ${getStatusTone(tracking?.deliveryStatus)}`}>
              {tracking?.deliveryStatus || 'Unknown'}
            </span>
          </article>

          <article className="rounded-[24px] border border-brand-100 bg-white p-4 shadow-premium">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">Payment Status</p>
            <span className={`mt-3 inline-flex rounded-full border px-3 py-1.5 text-sm font-semibold ${getStatusTone(tracking?.paymentStatus)}`}>
              {tracking?.paymentStatus || 'Unknown'}
            </span>
          </article>

          {!['Delivered', 'Cancelled'].includes(tracking?.orderStatus) ? (
          <article className="rounded-[24px] border border-brand-100 bg-white p-4 shadow-premium sm:col-span-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">Expected Delivery</p>
            <p className="mt-3 text-lg font-semibold text-brand-900">{expectedDeliveryText}</p>
            <p className="mt-1 text-sm text-stone-600">
              We update this estimate as your parcel moves through fulfilment.
            </p>
          </article>
          ) : null}

          {tracking?.shippingAddress ? (
            <article className="rounded-[24px] border border-brand-100 bg-white p-4 shadow-premium sm:col-span-2 xl:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">Delivery Address</p>
              <p className="mt-3 text-sm font-semibold text-brand-900">
                {tracking.shippingAddress.fullName} · {formatAddressType(tracking.shippingAddress.type)}
              </p>
              <p className="mt-1 text-sm text-stone-600">
                {tracking.shippingAddress.street}, {tracking.shippingAddress.landmark ? `${tracking.shippingAddress.landmark}, ` : ''}
                {tracking.shippingAddress.city}, {tracking.shippingAddress.state} - {tracking.shippingAddress.pincode}
              </p>
              <p className="mt-1 text-xs text-stone-500">Phone: {tracking.shippingAddress.phone}</p>
            </article>
          ) : null}
        </div>
      ) : null}

      {!isLoading && tracking?.deliveryOtp ? (
        <article className="rounded-[24px] border border-amber-300 bg-amber-50 p-5 shadow-premium">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-800">Your delivery code</p>
          <p className="mt-2 font-mono text-4xl font-bold tracking-[0.4em] text-amber-900">{tracking.deliveryOtp}</p>
          <p className="mt-2 text-sm text-amber-900/80">
            Your order is out for delivery. Tell this code to the delivery person <strong>only after you have received your order</strong>.
          </p>
        </article>
      ) : null}

      {!isLoading && tracking?.deliveryProofUrl ? (
        <article className="rounded-[24px] border border-emerald-200 bg-emerald-50/60 p-4 shadow-premium">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-800">Proof of delivery</p>
          <img
            src={tracking.deliveryProofUrl}
            alt="Photo taken at delivery"
            className="mt-3 max-h-72 w-full rounded-2xl object-cover sm:w-auto"
          />
        </article>
      ) : null}

      {!isLoading ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleReorder}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900"
          >
            Reorder Items
          </button>

          {tracking?.cancelAllowed ? (
            <button
              type="button"
              onClick={handleCancelOrder}
              disabled={isCancelling}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-rose-200 bg-white px-5 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:opacity-70"
            >
              {isCancelling ? 'Cancelling…' : 'Cancel Order'}
            </button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && (tracking?.items || []).length > 0 ? (
        <div className="rounded-[26px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6">
          <div className="mb-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Order Items</p>
            <h2 className="text-xl font-semibold text-brand-900">Purchased Products</h2>
          </div>

          <div className="space-y-3">
            {tracking.items.map((item) => (
              <article key={`${item.productId}-${item.name}`} className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 p-3">
                {item.image ? (
                  <img src={item.image} alt={item.name} className="h-16 w-16 rounded-2xl object-cover" />
                ) : (
                  <div className="h-16 w-16 rounded-2xl bg-brand-100" />
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-brand-900">{item.name}</p>
                  <p className="mt-1 text-xs text-stone-500">{item.category || 'Premium selection'}</p>
                  <p className="mt-1 text-xs text-stone-600">Qty {item.quantity}</p>
                </div>

                <p className="text-sm font-semibold text-brand-900">₹{Number(item.price || 0).toLocaleString('en-IN')}</p>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-[26px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((key) => (
              <div key={key} className="h-16 animate-pulse rounded-2xl bg-brand-50" />
            ))}
          </div>
        ) : (
          <>
            <div className="mb-4 inline-flex rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              Current Status: {tracking?.orderStatus || 'Unknown'}
            </div>

            <ol className="space-y-0">
              {(tracking?.timeline || []).map((step, index, allSteps) => (
                <li key={step.id} className="grid grid-cols-[28px_1fr] gap-3">
                  <div className="relative flex justify-center">
                    <span className={`mt-1 h-3.5 w-3.5 rounded-full border-2 ${toneByState(step.state)}`} />
                    {index < allSteps.length - 1 && (
                      <span className={`absolute top-5 h-full w-px ${step.state === 'done' ? 'bg-emerald-300' : 'bg-brand-100'}`} />
                    )}
                  </div>

                  <article className={`mb-5 rounded-2xl border p-3 ${step.state === 'active' ? 'border-brand-300 bg-brand-50/70' : 'border-brand-100 bg-white'}`}>
                    <p className="text-sm font-semibold text-brand-900">{step.label}</p>
                    <p className="mt-1 text-xs text-stone-600">
                      {step.at
                        ? new Date(step.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                        : 'Awaiting update'}
                    </p>
                  </article>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </motion.section>
  );
}

export default OrderTrackingPage;
