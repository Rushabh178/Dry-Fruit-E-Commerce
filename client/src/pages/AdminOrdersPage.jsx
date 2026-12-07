import GstNote from '../components/common/GstNote.jsx';
import { Fragment, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../components/live/Live.jsx';
import { getAdminRole } from '../services/admin/adminSession.js';
import usePermissions from '../hooks/usePermissions.js';
import { decideRefund, listAdminOrders, updateOrderStatus } from '../services/orders/ordersApi.js';
import { assignOrderDelivery, broadcastOrderDelivery, listDeliveryAgents } from '../services/staff/staffApi.js';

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

function canAssign(order) {
  return (
    !order.paymentPending &&
    !['Cancelled', 'Delivered', 'Out for Delivery'].includes(order.orderStatus)
  );
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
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

const CANCELLED_BY = {
  customer: 'the customer',
  admin: 'the store',
  delivery: 'the delivery person',
  system: 'the system (payment not completed)'
};

const REFUND_LABELS = {
  none: 'No refund',
  requested: 'Refund pending',
  processing: 'Refund in progress…',
  processed: 'Refunded',
  rejected: 'Refund rejected'
};

/** Why an order was cancelled + the refund decision (process in full / partly, or reject). */
function CancellationPanel({ order, canRefund, onChanged }) {
  const payment = order.payment;
  const refundStatus = payment?.refundStatus || 'none';
  const paid = payment?.status === 'captured';
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  async function decide(action) {
    let reason;
    if (action === 'reject') {
      reason = window.prompt('Reason for rejecting this refund (kept on record):');
      if (reason === null) return;
    } else {
      const value = amount === '' ? payment.refundAmount || payment.amount : Number(amount);
      if (!window.confirm(`Send a refund of ₹${Number(value).toLocaleString('en-IN')} to the customer's original payment method?`)) return;
    }
    setBusy(true);
    try {
      await decideRefund(payment._id, { action, amount: action === 'process' && amount !== '' ? Number(amount) : undefined, reason });
      toast.success(action === 'process' ? 'Refund sent.' : 'Refund rejected.');
      onChanged();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Could not complete the refund action.');
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-rose-800">Cancelled</p>
      <p className="mt-1 text-sm text-rose-900">
        By {CANCELLED_BY[order.cancellation?.by] || 'the store'}
        {order.cancellation?.reason ? ` — ${order.cancellation.reason}` : ''}
        {order.cancellation?.note ? ` (“${order.cancellation.note}”)` : ''}
        {order.cancellation?.at ? ` · ${new Date(order.cancellation.at).toLocaleString('en-IN')}` : ''}
      </p>
      {paid ? (
        <div className="mt-3 space-y-2 text-sm">
          <p className="font-semibold text-brand-900">
            {REFUND_LABELS[refundStatus] || refundStatus}
            {refundStatus === 'processed' ? ` · ₹${Number(payment.refundAmount || 0).toLocaleString('en-IN')}` : ''}
          </p>
          {payment.refundError ? <p className="text-xs text-red-700">Last attempt failed: {payment.refundError}</p> : null}
          {refundStatus === 'requested' && canRefund ? (
            <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
              <input
                type="number"
                min={1}
                max={payment.amount}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Amount (max ₹${payment.amount})`}
                className="h-9 w-44 rounded-xl border border-brand-200 bg-white px-3 text-sm"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => decide('process')}
                className="rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Working…' : `Refund ₹${Number(amount === '' ? payment.refundAmount || payment.amount : amount).toLocaleString('en-IN')}`}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => decide('reject')}
                className="rounded-full border border-rose-300 bg-white px-4 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-60"
              >
                Reject
              </button>
            </div>
          ) : null}
          {refundStatus === 'requested' && !canRefund ? (
            <p className="text-xs text-stone-500">A refund is waiting. Someone with the “Process refunds” permission needs to approve it.</p>
          ) : null}
        </div>
      ) : (
        <p className="mt-2 text-xs text-stone-600">No payment was taken for this order, so nothing to refund.</p>
      )}
    </div>
  );
}

function AdminOrdersPage() {
  const { can } = usePermissions();
  const canRefund = can('payments.refund');
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [agents, setAgents] = useState([]);
  const [assigningId, setAssigningId] = useState('');
  const [needsAssignmentOnly, setNeedsAssignmentOnly] = useState(false);
  const [dispatchFor, setDispatchFor] = useState(null); // { order, nextStatus }
  const [pickedAgent, setPickedAgent] = useState('');
  const [now, setNow] = useState(Date.now());

  // Ticks the "waiting for a delivery person" countdowns.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  // Only admins may force an order to Delivered; staff leave that to the delivery person (OTP).
  const isInventoryManager = !['admin', 'superadmin'].includes(getAdminRole());

  useEffect(() => {
    listDeliveryAgents()
      .then((data) => setAgents(Array.isArray(data) ? data : []))
      .catch(() => setAgents([]));
  }, []);

  const liveVersion = useLiveVersion();
  useEffect(() => {
    listAdminOrders()
      .then((data) => setOrders(Array.isArray(data) ? data : []))
      .catch(() => {
        if (liveVersion === 0) toast.error('Failed to load orders.');
      })
      .finally(() => setIsLoading(false));
  }, [liveVersion]);

  const filtered = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.orderStatus !== statusFilter) return false;
      if (needsAssignmentOnly && !(canAssign(order) && !order.assignedTo)) return false;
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
  }, [orders, statusFilter, paymentFilter, search, needsAssignmentOnly]);

  const counts = useMemo(() => {
    const map = { all: orders.length };
    for (const s of ORDER_STATUSES) {
      map[s] = orders.filter((o) => o.orderStatus === s).length;
    }
    return map;
  }, [orders]);

  function reloadOrders() {
    listAdminOrders()
      .then((data) => setOrders(Array.isArray(data) ? data : []))
      .catch(() => null);
  }

  async function handleStatusChange(orderId, nextStatus) {
    const order = orders.find((o) => o._id === orderId);
    let extra = {};
    if (nextStatus === 'Cancelled' && order) {
      const paid = order.payment?.status === 'captured';
      const reason = window.prompt(
        paid
          ? 'Cancelling returns the stock and automatically refunds the customer in full.\n\nReason (shown to the customer):'
          : 'Reason for cancelling (shown to the customer):'
      );
      if (reason === null) return;
      extra = { reason: reason.trim() || 'Cancelled by the store' };
    }
    // Shipping needs someone to carry it: ask who (or offer it to everyone).
    if (['Shipped', 'Out for Delivery'].includes(nextStatus) && order && !order.assignedTo) {
      setPickedAgent('');
      setDispatchFor({ order, nextStatus });
      return;
    }
    setUpdatingId(orderId);
    try {
      const updated = await updateOrderStatus(orderId, nextStatus, extra);
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, ...updated, payment: o.payment } : o))
      );
      if (nextStatus === 'Cancelled') reloadOrders(); // pick up the refund result
      toast.success(nextStatus === 'Cancelled' ? 'Order cancelled and stock returned.' : `Status → ${nextStatus}`);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to update status.');
    } finally {
      setUpdatingId('');
    }
  }

  async function handleAssign(orderId, agentId) {
    if (!agentId) return;
    setAssigningId(orderId);
    try {
      const result = await assignOrderDelivery(orderId, agentId);
      setOrders((prev) =>
        prev.map((o) =>
          o._id === orderId
            ? { ...o, orderStatus: result.orderStatus, assignedTo: result.assignedTo, assignedAt: result.assignedAt }
            : o
        )
      );
      toast.success(`Assigned to ${result.assignedTo?.name}`);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to assign order.');
    } finally {
      setAssigningId('');
    }
  }

  async function handleBroadcast(orderId) {
    setAssigningId(orderId);
    try {
      const result = await broadcastOrderDelivery(orderId);
      setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, dispatch: result.dispatch } : o)));
      toast.success(`Sent to ${result.notified} delivery staff — waiting up to 10 minutes.`);
      setDispatchFor(null);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to notify delivery staff.');
    } finally {
      setAssigningId('');
    }
  }

  async function handleModalAssign() {
    if (!pickedAgent || !dispatchFor) return;
    await handleAssign(dispatchFor.order._id, pickedAgent);
    setDispatchFor(null);
  }

  const hasActiveFilters = statusFilter !== 'all' || paymentFilter !== 'all' || search || needsAssignmentOnly;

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
          data-ro-ok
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
        <button
          type="button"
          data-ro-ok
          onClick={() => setNeedsAssignmentOnly((v) => !v)}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
            needsAssignmentOnly
              ? 'bg-rose-600 text-white shadow'
              : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          🔔 Needs delivery person (
          {orders.filter((o) => canAssign(o) && !o.assignedTo).length})
        </button>
        {[{ key: 'all', label: 'All' }, ...ORDER_STATUSES.map((s) => ({ key: s, label: s }))].map(
          ({ key, label }) => (
            <button
              key={key}
              type="button"
              data-ro-ok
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
                data-ro-ok
                onClick={() => {
                  setStatusFilter('all');
                  setPaymentFilter('all');
                  setSearch('');
                  setNeedsAssignmentOnly(false);
                }}
                className="rounded-full border border-brand-200 px-5 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] text-sm">
              <thead>
                <tr className="border-b border-brand-100 bg-brand-50/60 text-left text-xs font-semibold uppercase tracking-wide text-brand-600">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Update Status</th>
                  <th className="px-4 py-3">Delivery Person</th>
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
                                <option
                                  key={s}
                                  value={s}
                                  disabled={!allowed.includes(s) || (isInventoryManager && s === 'Delivered')}
                                >
                                  {s}
                                </option>
                              ))}
                            </select>
                            {isUpdating && (
                              <span className="text-xs text-brand-500">Saving…</span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          {order.assignedTo ? (
                            <p className="mb-1 text-xs font-semibold text-emerald-700">
                              🚚 {order.assignedTo.name}
                            </p>
                          ) : null}
                          {!order.assignedTo && order.dispatch?.status === 'open' ? (
                            <p className="mb-1 text-xs font-semibold text-amber-700">
                              ⏳ Waiting for a delivery person ·{' '}
                              {formatCountdown(new Date(order.dispatch.expiresAt).getTime() - now)}
                            </p>
                          ) : null}
                          {!order.assignedTo && order.dispatch?.status === 'escalated' ? (
                            <p className="mb-1 rounded-lg bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700">
                              ⏰ Nobody accepted — assign now
                            </p>
                          ) : null}
                          {canAssign(order) ? (
                            <div className="flex flex-col gap-1">
                              <select
                                value=""
                                disabled={assigningId === order._id || agents.length === 0}
                                onChange={(e) => handleAssign(order._id, e.target.value)}
                                className="h-8 rounded-xl border border-brand-200 bg-white px-2 text-xs text-brand-900 focus:outline-none focus:ring-1 focus:ring-brand-400 disabled:opacity-60"
                              >
                                <option value="">
                                  {assigningId === order._id
                                    ? 'Working…'
                                    : agents.length === 0
                                    ? 'No delivery staff'
                                    : order.assignedTo
                                    ? 'Reassign…'
                                    : 'Assign to…'}
                                </option>
                                {agents.map((agent) => (
                                  <option key={agent.id} value={agent.id}>{agent.name}</option>
                                ))}
                              </select>
                              {!order.assignedTo && order.dispatch?.status !== 'open' && agents.length > 0 ? (
                                <button
                                  type="button"
                                  disabled={assigningId === order._id}
                                  onClick={() => handleBroadcast(order._id)}
                                  className="h-8 rounded-xl border border-amber-300 bg-amber-50 px-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                                >
                                  📢 {order.dispatch?.status === 'escalated' ? 'Offer to all again' : 'Offer to all'}
                                </button>
                              ) : null}
                            </div>
                          ) : !order.assignedTo ? (
                            <span className="text-xs text-brand-400">—</span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-center text-brand-600">
                          {order.items?.length || 0}
                        </td>
                      </tr>

                      {/* Expanded detail row */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={9} className="bg-brand-50/30 px-6 py-5">
                            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                              {order.orderStatus === 'Cancelled' ? (
                                <CancellationPanel order={order} canRefund={canRefund} onChanged={reloadOrders} />
                              ) : null}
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
                                    <GstNote tax={order.tax} />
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

      {dispatchFor ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="w-full max-w-md space-y-4 rounded-[24px] bg-white p-5 shadow-premium">
            <div>
              <h3 className="text-xl font-semibold text-brand-900">Who will deliver this order?</h3>
              <p className="text-sm text-stone-600">
                #{String(dispatchFor.order._id).slice(-8).toUpperCase()} · {dispatchFor.order.shippingAddress?.fullName} · moving to{' '}
                <strong>{dispatchFor.nextStatus}</strong>
              </p>
            </div>

            <div className="space-y-2 rounded-2xl border border-brand-100 bg-brand-50/50 p-3">
              <p className="text-sm font-semibold text-brand-900">Pick a delivery person</p>
              <select
                value={pickedAgent}
                onChange={(e) => setPickedAgent(e.target.value)}
                className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm"
              >
                <option value="">Select…</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>{agent.name}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!pickedAgent || assigningId === dispatchFor.order._id}
                onClick={handleModalAssign}
                className="w-full rounded-full bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-50"
              >
                Assign &amp; ship
              </button>
            </div>

            <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-sm font-semibold text-amber-900">Or let delivery staff accept it</p>
              <p className="text-xs text-amber-800">
                Every delivery person gets a notification and the first to accept gets the order. If nobody accepts within
                10 minutes you'll be alerted to assign it yourself.
              </p>
              <button
                type="button"
                disabled={assigningId === dispatchFor.order._id || agents.length === 0}
                onClick={() => handleBroadcast(dispatchFor.order._id)}
                className="w-full rounded-full border border-amber-400 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
              >
                📢 Notify all delivery staff
              </button>
            </div>

            <button
              type="button"
              onClick={() => setDispatchFor(null)}
              className="w-full rounded-full border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-600 hover:bg-stone-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default AdminOrdersPage;
