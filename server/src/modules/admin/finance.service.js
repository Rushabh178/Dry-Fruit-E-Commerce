import Order from '../orders/orders.model.js';
import Payment from '../payments/payments.model.js';

/**
 * Finance view: money in, money back, and — for every cancelled order — whether the customer was refunded.
 *
 * outcome (one per cancelled order):
 *   not_paid        – nothing was charged, so there is nothing to refund
 *   needs_action    – paid, refund requested, waiting for a finance decision
 *   failed          – a refund was attempted but the gateway failed (retry from here)
 *   processing      – a refund call is in flight
 *   refunded        – money sent back
 *   rejected        – refund declined
 *   missing         – paid and cancelled but no refund request exists (should not happen; flagged)
 */
export const OUTCOMES = ['needs_action', 'failed', 'processing', 'refunded', 'rejected', 'missing', 'not_paid'];

function money(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

export function outcomeOf(payment) {
  if (!payment || payment.status !== 'captured') return 'not_paid';
  switch (payment.refundStatus) {
    case 'processed':
      return 'refunded';
    case 'rejected':
      return 'rejected';
    case 'processing':
      return 'processing';
    case 'requested':
      return payment.refundError ? 'failed' : 'needs_action';
    default:
      return 'missing';
  }
}

function toRow(order, payment) {
  const user = order.userId && typeof order.userId === 'object' ? order.userId : {};
  return {
    orderId: String(order._id),
    paymentId: payment ? String(payment._id) : null,
    customer: { name: user.name || '', email: user.email || '' },
    orderTotal: money(order.total),
    cancelledAt: order.cancellation?.at || order.updatedAt || null,
    cancelledBy: order.cancellation?.by || '',
    cancelReason: order.cancellation?.reason || '',
    cancelNote: order.cancellation?.note || '',
    outcome: outcomeOf(payment),
    paidAmount: payment?.status === 'captured' ? money(payment.amount) : 0,
    refundStatus: payment?.refundStatus || 'none',
    refundAmount: money(payment?.refundAmount),
    refundReason: payment?.refundReason || '',
    refundSource: payment?.refundSource || '',
    refundError: payment?.refundError || '',
    refundRequestedAt: payment?.refundRequestedAt || null,
    refundProcessedAt: payment?.refundProcessedAt || null,
    razorpayPaymentId: payment?.razorpayPaymentId || '',
    razorpayRefundId: payment?.razorpayRefundId || ''
  };
}

async function loadRows() {
  const orders = await Order.find({ orderStatus: 'Cancelled' })
    .sort({ updatedAt: -1 })
    .limit(2000)
    .populate('userId', 'name email')
    .lean();
  const payments = orders.length
    ? await Payment.find({ orderId: { $in: orders.map((o) => o._id) } })
        .sort({ createdAt: 1 })
        .lean()
    : [];

  // Latest captured payment wins; otherwise the latest attempt.
  const byOrder = new Map();
  for (const p of payments) {
    const key = String(p.orderId);
    const current = byOrder.get(key);
    if (!current || p.status === 'captured' || current.status !== 'captured') byOrder.set(key, p);
  }
  return orders.map((order) => toRow(order, byOrder.get(String(order._id))));
}

function matches(row, { outcome, q }) {
  if (outcome && outcome !== 'all' && row.outcome !== outcome) return false;
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return true;
  return [row.orderId, row.customer.name, row.customer.email, row.razorpayPaymentId, row.razorpayRefundId]
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

const financeService = {
  async summary() {
    const [captured, refunded, rows] = await Promise.all([
      Payment.aggregate([
        { $match: { status: 'captured' } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }
      ]),
      Payment.aggregate([
        { $match: { status: 'captured', refundStatus: 'processed' } },
        { $group: { _id: null, total: { $sum: '$refundAmount' }, count: { $sum: 1 } } }
      ]),
      loadRows()
    ]);

    const counts = Object.fromEntries(OUTCOMES.map((key) => [key, 0]));
    const owed = { needs_action: 0, failed: 0, processing: 0 };
    for (const row of rows) {
      counts[row.outcome] += 1;
      if (row.outcome in owed) owed[row.outcome] += row.paidAmount;
    }

    const collected = money(captured[0]?.total);
    const refundedTotal = money(refunded[0]?.total);
    return {
      collected,
      paymentsCount: captured[0]?.count || 0,
      refunded: refundedTotal,
      refundsCount: refunded[0]?.count || 0,
      net: money(collected - refundedTotal),
      awaitingRefund: money(owed.needs_action + owed.failed + owed.processing),
      cancelledOrders: rows.length,
      counts
    };
  },

  async listRefunds({ outcome = 'all', q = '', page = 1, limit = 25 } = {}) {
    const rows = (await loadRows()).filter((row) => matches(row, { outcome, q }));
    const size = Math.min(100, Math.max(1, Number(limit) || 25));
    const current = Math.max(1, Number(page) || 1);
    return {
      total: rows.length,
      page: current,
      pageSize: size,
      rows: rows.slice((current - 1) * size, current * size)
    };
  },

  async exportCsv({ outcome = 'all', q = '' } = {}) {
    const rows = (await loadRows()).filter((row) => matches(row, { outcome, q }));
    const header = [
      'Order', 'Customer', 'Email', 'Order total', 'Paid', 'Refund outcome', 'Refunded', 'Cancelled by',
      'Reason', 'Cancelled at', 'Refund processed at', 'Razorpay payment', 'Razorpay refund', 'Error'
    ];
    // Prefix risky leading characters so spreadsheets don't run customer-typed text as a formula.
    const cell = (value) => {
      let text = String(value ?? '');
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const lines = [header.map(cell).join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.orderId, r.customer.name, r.customer.email, r.orderTotal.toFixed(2), r.paidAmount.toFixed(2), r.outcome,
          r.refundAmount.toFixed(2), r.cancelledBy, [r.cancelReason, r.cancelNote].filter(Boolean).join(' - '),
          r.cancelledAt ? new Date(r.cancelledAt).toISOString() : '',
          r.refundProcessedAt ? new Date(r.refundProcessedAt).toISOString() : '',
          r.razorpayPaymentId, r.razorpayRefundId, r.refundError
        ]
          .map(cell)
          .join(',')
      );
    }
    return {
      fileName: `refunds-${new Date().toISOString().slice(0, 10)}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      content: lines.join('\n')
    };
  }
};

export default financeService;
