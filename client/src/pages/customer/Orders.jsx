import { Link } from 'react-router-dom';

function OrdersPage() {
  return (
    <section className="space-y-5 pb-20">
      <h1 className="text-3xl font-semibold text-brand-900">My Orders</h1>
      <div className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <p className="text-sm text-stone-700">Track your recent purchases and delivery updates.</p>
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-brand-100 bg-brand-50/70 p-4">
          <div>
            <p className="text-sm font-semibold text-brand-900">Order ORD-1092</p>
            <p className="text-xs text-brand-700">Placed on Mar 28, 2026</p>
          </div>
          <Link to="/orders/ORD-1092/tracking" className="rounded-full bg-brand-800 px-4 py-2 text-xs font-semibold text-white">
            Track
          </Link>
        </div>
      </div>
    </section>
  );
}

export default OrdersPage;
