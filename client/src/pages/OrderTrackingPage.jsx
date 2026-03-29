import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useParams } from 'react-router-dom';
import { getOrderTracking } from '../services/orders/ordersApi.js';

function OrderTrackingPage() {
  const { orderId = 'ORD-1092' } = useParams();
  const [timeline, setTimeline] = useState([]);

  useEffect(() => {
    getOrderTracking(orderId)
      .then((data) => setTimeline(data.timeline || []))
      .catch(() => {
        setTimeline([]);
      });
  }, [orderId]);

  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-5 pb-20">
      <h1 className="text-3xl font-semibold text-brand-900">Order Tracking</h1>
      <p className="text-sm text-stone-700">Tracking timeline for order {orderId}</p>

      <div className="rounded-[24px] border border-white/80 bg-white/85 p-5 shadow-premium">
        <ol className="space-y-4">
          {timeline.map((step) => (
            <li key={step.id} className="flex items-start gap-3">
              <span
                className={`mt-1 h-3.5 w-3.5 rounded-full ${
                  step.state === 'done' ? 'bg-emerald-600' : step.state === 'active' ? 'bg-brand-700' : 'bg-stone-300'
                }`}
              />
              <div>
                <p className="text-sm font-semibold text-brand-900">{step.label}</p>
                <p className="text-xs text-stone-600">{step.at ? new Date(step.at).toLocaleString() : 'Awaiting update'}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </motion.section>
  );
}

export default OrderTrackingPage;
