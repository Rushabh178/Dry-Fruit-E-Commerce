import { Fragment, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { listAdminOrders, updateOrderStatus } from '../services/orders/ordersApi.js';

const ORDER_STATUSES = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled'
];

const ORDER_FLOW = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered'];

const STATUS_COLORS = {
  Placed: 'bg-blue-100 text-blue-700',
  Confirmed: 'bg-indigo-100 text-indigo-700',
  Packed: 'bg-purple-100 text-purple-700',
  Shipped: 'bg-amber-100 text-amber-700',
  'Out for Delivery': 'bg-orange-100 text-orange-700',
  Delivered: 'bg-green-100 text-green-700',
  Cancelled: 'bg-red-100 text-red-700'
};

const PAYMENT_COLORS = {
  captured: 'bg-green-100 text-green-700',
  created: 'bg-amber-100 text-amber-700',
  failed: 'bg-red-100 text-red-700',
  expired: 'bg-stone-100 text-stone-600'
};

const PAYMENT_LABELS = {
  captured: 'Paid',
  created: 'Pending',
  failed: 'Failed',
  expired: 'Expired'
};

function getAllowedNextStatuses(current) {
  if (current === 'Delivered' || current === 'Cancelled') return [current];
  const idx = ORDER_FLOW.indexOf(current);
  const next = idx >= 0 && idx < ORDER_FLOW.length - 1 ? ORDER_FLOW[idx + 1] : null;
  const allowed = [current];
  if (next) allowed.push(next);
  allowed.push('Cancelled');
  return allowed;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function OrderStatusBadge({ status }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[status] || 'bg-stone-100 text-stone-600'}`}
    >
      {status}
    </span>
  );
}

function PaymentStatusBadge({ payment }) {
  if (!payment) {
    return (
      <span className="inline-flex items-center rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-500">
        No Payment
      </span>
    );
  }
  const label = PAYMENT_LABELS[payment.status] || payment.status;
  const cls = PAYMENT_COLORS[payment.status] || 'bg-stone-100 text-stone-600';
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>
      {label}
    </span>
  );
}

function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    listAdminOrders()
      .then((data) => setOrders(Array.isArray(data) ? data : []))
      .catch(() => {
        toast.error('Failed to load orders.');
        setOrders([]);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.orderStatus !== statusFilter) return false;
      if (paymentFilter !== 'all' && (order.payment?.status || 'none') !== paymentFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const id = String(order._id).toLowerCase();
        const name = String(order.userId?.name || '').toLowerCase();
        const email = String(order.userId?.email || '').toLowerCase();
        if (!id.includes(q) && !name.includes(q) && !email.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, paymentFilter, search]);

  const counts = useMemo(() => {
    const map = { all: orders.length };
    for (const s of ORDER_STATUSES) {
      map[s] = orders.filter((o) => o.orderStatus === s).length;
    }
    return map;
  }, [orders]);

  async function handleStatusChange(orderId, nextStatus) {
    setUpdatingId(orderId);
    try {
      const updated = await updateOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...updated, payment: o.payment } : o))
      );
      toast.success(`Status → ${nextStatus}`);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to update status.');
    } finally {
      setUpdatingId('');
    }
  }

  const hasActiveFilters = statusFilter !== 'all' || paymentFilter !== 'all' || search;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Orders</h1>
          <p className="mt-0.5 text-sm text-brand-600">
            {orders.length} order{orders.length !== 1 ? 's' : ''} total
          </p>
        </div>
      </div>

      {/* Search + payment filter */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Search by order ID or customer…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 w-full rounded-full border border-brand-200 bg-white px-4 text-sm text-brand-900 placeholder:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400 sm:w-64"
        />
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="h-9 rounded-full border border-brand-200 bg-white px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
        >
          <option value="all">All Payments</option>
          <option value="captured">Paid</option>
          <option value="created">Pending</option>
          <option value="failed">Failed</option>
          <option value="expired">Expired</option>
        </select>
      </div>

      {/* Order status pills */}
      <div className="flex flex-wrap gap-2">
        {[{ key: 'all', label: 'All' }, ...ORDER_STATUSES.map((s) => ({ key: s, label: s }))].map(
          ({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                statusFilter === key
                  ? 'bg-brand-800 text-white shadow'
                  : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
              }`}
            >
              {label}
              {counts[key] > 0 && (
                <span className="ml-1 opacity-70">({counts[key]})</span>
              )}
            </button>
          )
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-brand-200/70 bg-white shadow-sm">
        {isLoading ? (
          <div className="space-y-px p-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-brand-100/60" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          /* ── Empty state ── */
          <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-100">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="h-8 w-8 text-brand-400"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0
                    002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2
                    0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                />
              </svg>
            </div>
            <div>
              <p className="font-semibold text-brand-900">
                {orders.length === 0 ? 'No orders yet' : 'No orders match the filters'}
              </p>
              <p className="mt-1 text-sm text-brand-500">
                {orders.length === 0
                  ? 'Orders will appear here once customers start purchasing.'
                  : 'Try adjusting the search or filters above.'}
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setPaymentFilter('all');
                  setSearch('');
                }}
                className="rounded-full border border-brand-200 px-5 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-sm">
              <thead>
                <tr className="border-b border-brand-100 bg-brand-50/60 text-left text-xs font-semibold uppercase tracking-wide text-brand-600">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Update Status</th>
                  <th className="px-4 py-3 text-center">Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100">
                {filtered.map((order) => {
                  const shortId = String(order._id).slice(-8).toUpperCase();
                  const customer = order.userId;
                  const allowed = getAllowedNextStatuses(order.orderStatus);
                  const isUpdating = updatingId === order._id;
                  const isExpanded = expandedId === order._id;
                  const isFinal =
                    order.orderStatus === 'Delivered' || order.orderStatus === 'Cancelled';

                  return (
                    <Fragment key={order._id}>
                      <tr
                        className={`cursor-pointer transition hover:bg-brand-50/40 ${isExpanded ? 'bg-brand-50/30' : ''}`}
                        onClick={() => setExpandedId(isExpanded ? '' : order._id)}
                      >
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-brand-100 px-2 py-1 font-mono text-xs font-bold tracking-wider text-brand-800">
                            #{shortId}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-brand-600">{formatDate(order.createdAt)}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-brand-900">{customer?.name || '—'}</p>
                          <p className="text-xs text-brand-500">{customer?.email || ''}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-brand-900">
                          ₹{Number(order.total || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            <PaymentStatusBadge payment={order.payment} />
                            <p className="text-[10px] text-brand-500">Razorpay</p>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <OrderStatusBadge status={order.orderStatus} />
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-2">
                            <select
                              value={order.orderStatus}
                              onChange={(e) => handleStatusChange(order._id, e.target.value)}
                              disabled={isUpdating || isFinal}
                              className="h-8 rounded-xl border border-brand-200 bg-white px-2 text-xs text-brand-900 focus:outline-none focus:ring-1 focus:ring-brand-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {ORDER_STATUSES.map((s) => (
                                <option key={s} value={s} disabled={!allowed.includes(s)}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            {isUpdating && (
                              <span className="text-xs text-brand-500">Saving…</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center text-brand-600">
                          {order.items?.length || 0}
                        </td>
                      </tr>

                      {/* Expanded detail row */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="bg-brand-50/30 px-6 py-5">
                            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                              {/* Shipping */}
                              <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">
                                  Shipping Address
                                </p>
                                {order.shippingAddress ? (
                                  <div className="space-y-0.5 text-sm leading-relaxed text-brand-800">
                                    <p className="font-medium">{order.shippingAddress.fullName}</p>
                                    <p>
                                      {order.shippingAddress.street}
                                      {order.shippingAddress.landmark
                                        ? `, ${order.shippingAddress.landmark}`
                                        : ''}
                                    </p>
                                    <p>
                                      {order.shippingAddress.city},{' '}
                                      {order.shippingAddress.state} —{' '}
                                      {order.shippingAddress.pincode}
                                    </p>
                                    <p className="text-brand-500">
                                      {order.shippingAddress.phone}
                                    </p>
                                  </div>
                                ) : (
                                  <p className="text-sm text-brand-500">—</p>
                                )}
                              </div>

                              {/* Payment detail */}
                              <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">
                                  Payment Detail
                                </p>
                                <div className="space-y-1 text-sm text-brand-800">
                                  <p>
                                    Method:{' '}
                                    <span className="font-medium">Razorpay Online</span>
                                  </p>
                                  {order.payment?.razorpayOrderId && (
                                    <p className="truncate text-xs text-brand-500">
                                      RZP: {order.payment.razorpayOrderId}
                                    </p>
                                  )}
                                  {order.payment?.couponCode && (
                                    <p>
                                      Coupon:{' '}
                                      <span className="font-mono font-semibold">
                                        {order.payment.couponCode}
                                      </span>
                                    </p>
                                  )}
                                  <div className="mt-1 border-t border-brand-100 pt-1 text-xs text-brand-600">
                                    <p>
                                      Subtotal: ₹
                                      {Number(order.subtotal || 0).toLocaleString('en-IN')}
                                    </p>
                                    {order.discount > 0 && (
                                      <p>
                                        Discount: −₹
                                        {Number(order.discount).toLocaleString('en-IN')}
                                      </p>
                                    )}
                                    {order.deliveryFee > 0 && (
                                      <p>
                                        Delivery: ₹
                                        {Number(order.deliveryFee).toLocaleString('en-IN')}
                                      </p>
                                    )}
                                    <p className="font-semibold text-brand-900">
                                      Total: ₹
                                      {Number(order.total || 0).toLocaleString('en-IN')}
                                    </p>
                                  </div>
                                </div>
                              </div>

                              {/* Items */}
                              <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">
                                  Items ({order.items?.length || 0})
                                </p>
                                <ul className="space-y-1.5 text-sm text-brand-800">
                                  {(order.items || []).map((item, idx) => (
                                    <li key={idx} className="flex justify-between gap-2">
                                      <span>
                                        {item.productId?.name ||
                                          `Product …${String(item.productId || '').slice(-6)}`}
                                        {item.variantWeight ? ` (${item.variantWeight})` : ''}
                                        {' '}× {item.quantity}
                                      </span>
                                      <span className="shrink-0 font-medium">
                                        ₹
                                        {Number(
                                          item.unitPrice * item.quantity
                                        ).toLocaleString('en-IN')}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminOrdersPage;
