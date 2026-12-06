// Refund + cancellation tests. The database and Razorpay are replaced by in-memory fakes, so this runs offline.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';

const { default: Order } = await import('../src/modules/orders/orders.model.js');
const { default: Product } = await import('../src/modules/products/products.model.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: User } = await import('../src/modules/users/users.model.js');
const { default: ordersService } = await import('../src/modules/orders/orders.service.js');
const { default: refundsService, setRazorpayClient } = await import('../src/modules/payments/refunds.service.js');
const { default: adminService } = await import('../src/modules/admin/admin.service.js');
const { default: paymentsService } = await import('../src/modules/payments/payments.service.js');

const oid = (n) => String(n).padStart(24, '0');
const CUSTOMER = oid(1), OTHER = oid(2), AGENT = oid(3), ADMIN = oid(4), ORDER = oid(10), PAY = oid(20), PROD = oid(30), VARIANT = oid(31);

// ── tiny in-memory store ─────────────────────────────────────────────────────
let db;
const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => String(a) === String(b);
function matches(doc, filter) {
  return Object.entries(filter).every(([key, cond]) => {
    const value = key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc);
    if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
      if ('$in' in cond) return cond.$in.some((x) => same(x, value));
      if ('$nin' in cond) return !cond.$nin.some((x) => same(x, value));
      if ('$gte' in cond) return Number(value) >= cond.$gte;
      if ('$ne' in cond) return !same(cond.$ne, value);
    }
    return same(cond, value);
  });
}
function applyUpdate(doc, update, options = {}) {
  for (const [k, v] of Object.entries(update.$set || {})) doc[k] = v;
  for (const [k, v] of Object.entries(update.$push || {})) (doc[k] ||= []).push(v);
  for (const [k, v] of Object.entries(update.$inc || {})) {
    if (k.startsWith('variants.$[variant]')) {
      const id = options.arrayFilters?.[0]?.['variant._id'];
      const variant = doc.variants.find((x) => same(x._id, id));
      variant[k.split('.').pop()] += v;
    } else doc[k] = (doc[k] || 0) + v;
  }
}
const thenable = (valueFn) => {
  const chain = {
    select: () => chain,
    sort: () => chain,
    lean: () => chain,
    then: (res, rej) => Promise.resolve().then(valueFn).then(res, rej)
  };
  return chain;
};
const withSave = (doc, store) => {
  if (!doc) return null;
  Object.defineProperty(doc, 'toObject', { enumerable: false, configurable: true, value: () => clone(doc) });
  return Object.defineProperty(doc, 'save', { enumerable: false, configurable: true, value: async () => { store[store.indexOf(store.find((x) => same(x._id, doc._id)))] = doc; return doc; } });
};

let rzCalls;
let rzBehavior;

function seed({ paid = true, status = 'Confirmed', refundStatus = 'none', amount = 500 } = {}) {
  db = {
    orders: [{
      _id: ORDER, userId: CUSTOMER, orderStatus: status, paymentPending: !paid, assignedTo: AGENT, total: amount,
      items: [{ productId: PROD, variantId: VARIANT, quantity: 2 }], trackingHistory: [{ status: 'Placed' }], dispatch: { status: 'none' }
    }],
    products: [{ _id: PROD, stock: 10, lockedStock: paid ? 0 : 2, variants: [{ _id: VARIANT, stock: 5 }] }],
    payments: [{ _id: PAY, orderId: ORDER, userId: CUSTOMER, status: paid ? 'captured' : 'created', amount, razorpayPaymentId: paid ? 'pay_123' : '', refundStatus, refundAmount: 0, createdAt: 1 }]
  };
  rzCalls = [];
  rzBehavior = async (paymentId, body) => ({ id: 'rfnd_1', payment_id: paymentId, amount: body.amount });
  setRazorpayClient({ payments: { refund: (...args) => { rzCalls.push(args); return rzBehavior(...args); } } });
}

beforeEach(() => seed());

// ── model stubs ──────────────────────────────────────────────────────────────
Order.findOneAndUpdate = async (filter, update, options = {}) => {
  const doc = db.orders.find((o) => matches(o, filter));
  if (!doc) return null;
  const before = clone(doc);
  applyUpdate(doc, update, options);
  return options.new ? clone(doc) : before;
};
Order.findById = (id) => thenable(() => withSave(db.orders.find((o) => same(o._id, id)), db.orders));
Order.find = () => thenable(() => []);
Product.findOneAndUpdate = async (filter, update, options = {}) => {
  const doc = db.products.find((p) => matches(p, filter));
  if (!doc) return null;
  applyUpdate(doc, update, options);
  return clone(doc);
};
Product.findByIdAndUpdate = async (id, update) => Product.findOneAndUpdate({ _id: id }, update);
Payment.findOne = (filter) => thenable(() => withSave(db.payments.filter((p) => matches(p, filter)).sort((a, b) => b.createdAt - a.createdAt)[0], db.payments));
Payment.findById = (id) => thenable(() => withSave(db.payments.find((p) => same(p._id, id)), db.payments));
Payment.findOneAndUpdate = async (filter, update, options = {}) => {
  const doc = db.payments.find((p) => matches(p, filter));
  if (!doc) return null;
  applyUpdate(doc, update);
  return withSave(options.new === false ? clone(doc) : doc, db.payments);
};
Payment.updateOne = async (filter, update) => { const d = db.payments.find((p) => matches(p, filter)); if (d) applyUpdate(d, update); };
Payment.updateMany = async (filter, update) => { db.payments.filter((p) => matches(p, filter)).forEach((d) => applyUpdate(d, update)); };
User.findById = () => thenable(() => ({ name: 'Test', email: '' }));

const payment = () => db.payments[0];
const order = () => db.orders[0];
const product = () => db.products[0];

// ── refunds service ──────────────────────────────────────────────────────────
describe('refundsService', () => {
  it('requestForOrder opens one request for a paid order, and nothing for an unpaid one', async () => {
    const p = await refundsService.requestForOrder(ORDER, { reason: 'x', source: 'admin' });
    assert.equal(p.refundStatus, 'requested');
    assert.equal(p.refundAmount, 500);
    seed({ paid: false });
    assert.equal(await refundsService.requestForOrder(ORDER, {}), null);
  });

  it('issue sends the full amount to Razorpay in paise and marks it processed', async () => {
    await refundsService.requestForOrder(ORDER, { reason: 'x', source: 'admin' });
    const done = await refundsService.issue(PAY, { actorId: ADMIN });
    assert.equal(rzCalls.length, 1);
    assert.equal(rzCalls[0][0], 'pay_123');
    assert.equal(rzCalls[0][1].amount, 50000);
    assert.equal(done.refundStatus, 'processed');
    assert.equal(done.razorpayRefundId, 'rfnd_1');
  });

  it('supports a partial refund and refuses an amount above what was paid', async () => {
    await refundsService.requestForOrder(ORDER, {});
    await assert.rejects(refundsService.issue(PAY, { amount: 600 }), /between 1 and 500/);
    assert.equal(payment().refundStatus, 'requested', 'a bad amount must not consume the request');
    await assert.rejects(refundsService.issue(PAY, { amount: 0 }), /between 1 and 500/);
    await refundsService.issue(PAY, { amount: 120.5 });
    assert.equal(rzCalls[0][1].amount, 12050);
    assert.equal(payment().refundAmount, 120.5);
  });

  it('never refunds twice, even when two requests race', async () => {
    await refundsService.requestForOrder(ORDER, {});
    // Make Razorpay slow so the second call arrives while the first is "processing".
    rzBehavior = async () => { await new Promise((r) => setTimeout(r, 20)); return { id: 'rfnd_1' }; };
    const results = await Promise.allSettled([refundsService.issue(PAY, {}), refundsService.issue(PAY, {})]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(rzCalls.length, 1);
    await assert.rejects(refundsService.issue(PAY, {}), /already been refunded/);
  });

  it('a gateway failure leaves the request open with the error saved, and can be retried', async () => {
    await refundsService.requestForOrder(ORDER, {});
    rzBehavior = async () => { throw { error: { description: 'Insufficient balance' } }; };
    await assert.rejects(refundsService.issue(PAY, {}), (e) => e.statusCode === 502 && /Insufficient balance/.test(e.message));
    assert.equal(payment().refundStatus, 'requested');
    assert.match(payment().refundError, /Insufficient balance/);
    rzBehavior = async () => ({ id: 'rfnd_2' });
    const done = await refundsService.issue(PAY, {});
    assert.equal(done.refundStatus, 'processed');
    assert.equal(done.refundError, '');
  });

  it('refuses unpaid payments and payments without a gateway id', async () => {
    seed({ paid: false });
    await assert.rejects(refundsService.issue(PAY, {}), /paid order|no open refund/i);
    seed();
    payment().razorpayPaymentId = '';
    await refundsService.requestForOrder(ORDER, {});
    await assert.rejects(refundsService.issue(PAY, {}), /no gateway payment id/);
    assert.equal(payment().refundStatus, 'requested');
  });

  it('reject closes a request once and keeps the reason', async () => {
    await refundsService.requestForOrder(ORDER, {});
    const r = await refundsService.reject(PAY, { reason: 'Customer refused without cause', actorId: ADMIN });
    assert.equal(r.refundStatus, 'rejected');
    assert.equal(payment().refundReason, 'Customer refused without cause');
    await assert.rejects(refundsService.reject(PAY, {}), /no open refund request/);
    await assert.rejects(refundsService.issue(PAY, {}), /no open refund request/);
    assert.equal(rzCalls.length, 0);
  });

  it('autoRefund never throws: gateway trouble leaves a pending request', async () => {
    rzBehavior = async () => { throw new Error('network down'); };
    const out = await refundsService.autoRefund(ORDER, { reason: 'x', source: 'customer' });
    assert.equal(out.status, 'pending');
    assert.equal(payment().refundStatus, 'requested');
  });
});

// ── customer cancellation ────────────────────────────────────────────────────
describe('customer cancels', () => {
  const customer = { userId: CUSTOMER, role: 'user' };

  it('a paid, not-yet-packed order is cancelled, stock returned and refund issued automatically', async () => {
    const out = await ordersService.cancelOrder(ORDER, customer, { reason: 'changed_mind' }).catch((e) => e);
    // getTracking needs real mongoose chains; the cancellation itself must already be done:
    assert.equal(order().orderStatus, 'Cancelled');
    assert.equal(order().cancellation.by, 'customer');
    assert.equal(order().cancellation.reason, 'Changed my mind');
    assert.equal(product().stock, 12);
    assert.equal(product().variants[0].stock, 7, 'weight-variant stock is restored too');
    assert.equal(payment().refundStatus, 'processed');
    assert.equal(rzCalls[0][1].amount, 50000);
    assert.ok(out);
  });

  it('an unpaid (Placed) order releases its reservation and has nothing to refund', async () => {
    seed({ paid: false, status: 'Placed' });
    await ordersService.cancelOrder(ORDER, customer, {}).catch(() => null);
    assert.equal(order().orderStatus, 'Cancelled');
    assert.equal(product().lockedStock, 0);
    assert.equal(product().stock, 10);
    assert.equal(payment().status, 'failed');
    assert.equal(rzCalls.length, 0);
  });

  for (const status of ['Packed', 'Shipped', 'Out for Delivery', 'Delivered']) {
    it(`cannot cancel once ${status} (no refund / exchange policy)`, async () => {
      seed({ status });
      await assert.rejects(ordersService.cancelOrder(ORDER, customer, {}), (e) => e.statusCode === 409 && /refund or exchange/i.test(e.message));
      assert.equal(order().orderStatus, status);
      assert.equal(product().stock, 10);
      assert.equal(rzCalls.length, 0);
    });
  }

  it("cannot cancel someone else's order", async () => {
    await assert.rejects(ordersService.cancelOrder(ORDER, { userId: OTHER, role: 'user' }, {}), (e) => e.statusCode === 403);
    assert.equal(order().orderStatus, 'Confirmed');
  });

  it('cancelling twice returns stock and refunds only once', async () => {
    await ordersService.cancelOrder(ORDER, customer, {}).catch(() => null);
    await assert.rejects(ordersService.cancelOrder(ORDER, customer, {}), /already cancelled/);
    assert.equal(product().stock, 12);
    assert.equal(rzCalls.length, 1);
  });

  it('two simultaneous cancels only win once', async () => {
    const results = await Promise.allSettled([
      ordersService.cancelOrder(ORDER, customer, {}),
      ordersService.cancelOrder(ORDER, customer, {})
    ]);
    assert.equal(product().stock, 12, 'stock must be returned exactly once');
    assert.equal(rzCalls.length, 1, 'exactly one refund');
    assert.ok(results.some((r) => r.status === 'rejected'));
  });

  it('if Razorpay is down the order still cancels and the refund waits for an admin', async () => {
    rzBehavior = async () => { throw new Error('gateway timeout'); };
    await ordersService.cancelOrder(ORDER, customer, {}).catch(() => null);
    assert.equal(order().orderStatus, 'Cancelled');
    assert.equal(payment().refundStatus, 'requested');
  });

  it('the old customer refund-request endpoint now follows the no-refund policy', async () => {
    await assert.rejects(
      paymentsService.requestRefund(ORDER, { userId: CUSTOMER }, { reason: 'dont like it' }),
      (e) => e.statusCode === 409 && /no refund or exchange/i.test(e.message)
    );
  });
});

// ── delivery person cancels ──────────────────────────────────────────────────
describe('delivery person reports a failed delivery', () => {
  const agent = { userId: AGENT, role: 'delivery' };

  for (const status of ['Shipped', 'Out for Delivery']) {
    it(`works while ${status}: cancelled with reason, stock back, refund REQUEST opened (not auto-paid)`, async () => {
      seed({ status });
      const out = await ordersService.cancelDelivery(ORDER, agent, { reason: 'customer_unavailable' });
      assert.equal(out.orderStatus, 'Cancelled');
      assert.equal(order().cancellation.by, 'delivery');
      assert.equal(order().cancellation.reason, 'Customer not available at the address');
      assert.equal(product().stock, 12);
      assert.equal(payment().refundStatus, 'requested');
      assert.equal(payment().refundSource, 'delivery');
      assert.equal(rzCalls.length, 0, 'no money moves until an admin decides');
    });
  }

  it('needs a valid reason, and a description for "other"', async () => {
    seed({ status: 'Shipped' });
    await assert.rejects(ordersService.cancelDelivery(ORDER, agent, {}), /reason/i);
    await assert.rejects(ordersService.cancelDelivery(ORDER, agent, { reason: 'made_up' }), /reason/i);
    await assert.rejects(ordersService.cancelDelivery(ORDER, agent, { reason: 'other' }), /describe/i);
    await ordersService.cancelDelivery(ORDER, agent, { reason: 'other', note: 'Gate locked, nobody answered' });
    assert.equal(order().cancellation.note, 'Gate locked, nobody answered');
  });

  it('only the assigned agent, and only for shipped orders', async () => {
    seed({ status: 'Shipped' });
    await assert.rejects(ordersService.cancelDelivery(ORDER, { userId: OTHER, role: 'delivery' }, { reason: 'wrong_address' }), (e) => e.statusCode === 403);
    for (const status of ['Confirmed', 'Packed', 'Delivered', 'Cancelled']) {
      seed({ status });
      await assert.rejects(ordersService.cancelDelivery(ORDER, agent, { reason: 'wrong_address' }), (e) => e.statusCode === 409, status);
    }
  });

  it('admin can then approve the request in full or in part, or reject it', async () => {
    seed({ status: 'Out for Delivery' });
    await ordersService.cancelDelivery(ORDER, agent, { reason: 'customer_refused' });
    const partial = await adminService.processRefund(PAY, { action: 'process', amount: 400 }, { userId: ADMIN });
    assert.equal(partial.refundStatus, 'processed');
    assert.equal(rzCalls[0][1].amount, 40000);

    seed({ status: 'Out for Delivery' });
    await ordersService.cancelDelivery(ORDER, agent, { reason: 'customer_refused' });
    const rejected = await adminService.processRefund(PAY, { action: 'reject', reason: 'Refused without reason' }, { userId: ADMIN });
    assert.equal(rejected.refundStatus, 'rejected');
    assert.equal(rzCalls.length, 0);
    await assert.rejects(adminService.processRefund(PAY, { action: 'bogus' }, {}), /action must be/);
  });
});

// ── admin / staff cancellation ───────────────────────────────────────────────
describe('admin cancels through the status change', () => {
  it('returns stock and refunds automatically instead of only flipping the status', async () => {
    seed({ status: 'Packed' });
    await ordersService.updateStatus(ORDER, { orderStatus: 'Cancelled', reason: 'Out of stock' }, { userId: ADMIN, role: 'admin' });
    assert.equal(order().orderStatus, 'Cancelled');
    assert.equal(order().cancellation.by, 'admin');
    assert.equal(order().cancellation.reason, 'Out of stock');
    assert.equal(product().stock, 12);
    assert.equal(payment().refundStatus, 'processed');
  });

  it('a delivered or already-cancelled order cannot be cancelled', async () => {
    seed({ status: 'Delivered' });
    await assert.rejects(ordersService.updateStatus(ORDER, { orderStatus: 'Cancelled' }, { userId: ADMIN, role: 'admin' }), /Invalid status transition/);
    seed({ status: 'Cancelled' });
    assert.equal((await ordersService.updateStatus(ORDER, { orderStatus: 'Cancelled' }, { userId: ADMIN, role: 'admin' })).orderStatus, 'Cancelled');
    assert.equal(product().stock, 10);
  });
});
