import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { listAdminOrders, updateOrderStatus } from '../services/orders/ordersApi.js';

const STATUS_OPTIONS = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled'
];

function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingOrderId, setUpdatingOrderId] = useState('');

  useEffect(() => {
    listAdminOrders()
      .then((data) => setOrders(data))
      .catch(() => setOrders([]))
      .finally(() => setIsLoading(false));
  }, []);

  const changeStatus = async (orderId, nextStatus) => {
    setUpdatingOrderId(orderId);
    try {
      const updated = await updateOrderStatus(orderId, nextStatus);
      setOrders((current) => current.map((order) => (order._id === orderId ? updated : order)));
      toast.success(`Order status changed to ${nextStatus}`);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to update order status.');
    } finally {
      setUpdatingOrderId('');
    }
  };

  return (
    <section className="space-y-4">
      <h2 className="text-3xl font-semibold text-brand-900">Admin Orders</h2>
      <div className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <p className="text-sm text-stone-700">Update order lifecycle statuses from dashboard.</p>

        {isLoading ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((key) => (
              <div key={key} className="h-20 animate-pulse rounded-2xl bg-brand-50" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-700">
            No orders found.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {orders.map((order) => (
              <article key={order._id} className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-brand-900">Order #{String(order._id).slice(-8).toUpperCase()}</p>
                    <p className="text-xs text-brand-700">Customer: {order.userId?.name || order.userId?.email || 'Unknown'}</p>
                    <p className="text-xs text-brand-700">Total: ₹{Number(order.total || 0).toLocaleString('en-IN')}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={order.orderStatus}
                      onChange={(event) => changeStatus(order._id, event.target.value)}
                      disabled={updatingOrderId === order._id}
                      className="h-10 rounded-full border border-brand-200 bg-white px-3 text-sm text-brand-900"
                    >
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminOrdersPage;
