// Finance page: refund outcome per cancelled order, totals, filters, CSV, and who is allowed in.
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { default: Order } = await import('../src/modules/orders/orders.model.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: financeService, outcomeOf } = await import('../src/modules/admin/finance.service.js');
const { default: accessService } = await import('../src/modules/access/access.service.js');
const { requirePermission } = await import('../src/middlewares/auth.middleware.js');
const { SYSTEM_GROUPS, ALL_PERMISSIONS } = await import('../src/modules/access/permissions.catalog.js');

const oid = (n) => String(n).padStart(24, '0');
const chain = (rows) => {
  const q = { sort: () => q, limit: () => q, populate: () => q, lean: async () => rows };
  return q;
};

const orders = [
  { _id: oid(1), userId: { name: 'Asha', email: 'asha@x.com' }, total: 500, cancellation: { by: 'customer', reason: 'changed_mind' } },
  { _id: oid(2), userId: { name: 'Bala', email: 'bala@x.com' }, total: 300, cancellation: { by: 'delivery', reason: 'customer_unavailable' } },
  { _id: oid(3), userId: { name: 'Chitra', email: 'chitra@x.com' }, total: 200, cancellation: { by: 'system', reason: 'payment_expired' } },
  { _id: oid(4), userId: { name: 'Dev', email: 'dev@x.com' }, total: 700, cancellation: { by: 'admin', reason: '=HYPERLINK("evil")' } },
  { _id: oid(5), userId: { name: 'Esha', email: 'esha@x.com' }, total: 100, cancellation: { by: 'delivery', reason: 'x' } }
];
const payments = [
  { _id: oid(11), orderId: oid(1), status: 'captured', amount: 500, refundStatus: 'processed', refundAmount: 500, razorpayRefundId: 'rfnd_1' },
  { _id: oid(12), orderId: oid(2), status: 'captured', amount: 300, refundStatus: 'requested', refundAmount: 0 },
  { _id: oid(13), orderId: oid(3), status: 'failed', amount: 200, refundStatus: 'none' },
  { _id: oid(14), orderId: oid(4), status: 'captured', amount: 700, refundStatus: 'none' },
  { _id: oid(15), orderId: oid(5), status: 'captured', amount: 100, refundStatus: 'requested', refundError: 'gateway down' }
];

const realOrderFind = Order.find;
const realPayFind = Payment.find;
const realAgg = Payment.aggregate;
function stub() {
  Order.find = () => chain(orders);
  Payment.find = () => chain(payments);
  Payment.aggregate = async (pipeline) => {
    const match = pipeline[0].$match;
    const rows = payments.filter((p) => p.status === match.status && (!match.refundStatus || p.refundStatus === match.refundStatus));
    const field = match.refundStatus ? 'refundAmount' : 'amount';
    return rows.length ? [{ _id: null, total: rows.reduce((s, p) => s + p[field], 0), count: rows.length }] : [];
  };
}
afterEach(() => {
  Order.find = realOrderFind;
  Payment.find = realPayFind;
  Payment.aggregate = realAgg;
});

describe('refund outcome', () => {
  it('maps every payment state', () => {
    assert.equal(outcomeOf(null), 'not_paid');
    assert.equal(outcomeOf({ status: 'failed' }), 'not_paid');
    assert.equal(outcomeOf({ status: 'created' }), 'not_paid');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'processed' }), 'refunded');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'rejected' }), 'rejected');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'processing' }), 'processing');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'requested' }), 'needs_action');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'requested', refundError: 'x' }), 'failed');
    assert.equal(outcomeOf({ status: 'captured', refundStatus: 'none' }), 'missing');
  });
});

describe('finance service', () => {
  it('totals money in, money back and what is still owed', async () => {
    stub();
    const s = await financeService.summary();
    assert.equal(s.collected, 1600);
    assert.equal(s.refunded, 500);
    assert.equal(s.net, 1100);
    assert.equal(s.awaitingRefund, 400); // order 2 (300) + failed order 5 (100)
    assert.equal(s.cancelledOrders, 5);
    assert.deepEqual(
      { r: s.counts.refunded, n: s.counts.needs_action, f: s.counts.failed, p: s.counts.not_paid, m: s.counts.missing },
      { r: 1, n: 1, f: 1, p: 1, m: 1 }
    );
  });

  it('lists every cancelled order with who cancelled and the refund state', async () => {
    stub();
    const all = await financeService.listRefunds({});
    assert.equal(all.total, 5);
    const first = all.rows.find((r) => r.orderId === oid(1));
    assert.equal(first.outcome, 'refunded');
    assert.equal(first.razorpayRefundId, 'rfnd_1');
    assert.equal(first.cancelledBy, 'customer');
    const unpaid = all.rows.find((r) => r.orderId === oid(3));
    assert.equal(unpaid.outcome, 'not_paid');
    assert.equal(unpaid.paidAmount, 0);
  });

  it('filters by outcome and by search text, and pages', async () => {
    stub();
    assert.equal((await financeService.listRefunds({ outcome: 'needs_action' })).rows[0].orderId, oid(2));
    assert.equal((await financeService.listRefunds({ outcome: 'failed' })).rows[0].refundError, 'gateway down');
    assert.equal((await financeService.listRefunds({ q: 'CHITRA' })).total, 1);
    const paged = await financeService.listRefunds({ page: 2, limit: 2 });
    assert.equal(paged.rows.length, 2);
    assert.equal(paged.total, 5);
  });

  it('exports CSV and neutralises spreadsheet formulas', async () => {
    stub();
    const csv = await financeService.exportCsv({});
    const lines = csv.content.split('\n');
    assert.equal(lines.length, 6);
    assert.ok(lines[0].startsWith('"Order"'));
    assert.ok(csv.content.includes(`"'=HYPERLINK`), 'leading = must be escaped');
    assert.ok(!/(^|,)"=/m.test(csv.content));
  });
});

describe('finance access', () => {
  const run = async (perms, role = 'staff') => {
    const real = accessService.resolveForUser;
    accessService.resolveForUser = async () => ({ unrestricted: ['admin', 'superadmin'].includes(role), permissions: perms, group: null });
    try {
      let result;
      await requirePermission('finance.view')({ user: { userId: oid(9), role } }, {}, (e) => (result = e || 'ok'));
      return result === 'ok' ? 'ok' : result?.statusCode;
    } finally {
      accessService.resolveForUser = real;
    }
  };

  it('only finance.view (or an unrestricted role) gets in', async () => {
    assert.equal(await run([]), 403);
    assert.equal(await run(['orders.view', 'payments.refund']), 403);
    assert.equal(await run(['finance.view']), 'ok');
    assert.equal(await run([], 'admin'), 'ok');
    assert.equal(await run([], 'superadmin'), 'ok');
  });

  it('has a Finance Admin group that can see and decide refunds but cannot touch products or staff', () => {
    const group = SYSTEM_GROUPS.find((g) => g.key === 'finance_admin');
    assert.ok(group);
    assert.ok(group.permissions.includes('finance.view') && group.permissions.includes('payments.refund'));
    assert.ok(!group.permissions.some((p) => /^(products|inventory|staff|users|access)\./.test(p)));
    for (const p of group.permissions) assert.ok(ALL_PERMISSIONS.includes(p), p);
  });
});
