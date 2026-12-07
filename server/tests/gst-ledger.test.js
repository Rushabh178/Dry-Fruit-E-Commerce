// GST in the books: sales and refunds split out the tax, and the account pop-up shows what is behind each figure.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'gst-docs-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: Order } = await import('../src/modules/orders/orders.model.js');
const { default: Product } = await import('../src/modules/products/products.model.js');
const { default: User } = await import('../src/modules/users/users.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds } = await import('../src/modules/accounting/accounting.service.js');
const { default: inv, resetInvoiceCache } = await import('../src/modules/accounting/invoices.service.js');
const { default: payments } = await import('../src/modules/payments/payments.service.js');

const fakes = {};
before(() => {
  for (const [name, model] of Object.entries(models)) if (model?.modelName) fakes[name] = installFake(model, name === 'Invoice' ? { unique: ['orderId', 'invoiceNo'] } : name === 'JournalEntry' ? { unique: ['sourceKey'] } : undefined);
  Object.assign(fakes, { payment: installFake(Payment), order: installFake(Order), product: installFake(Product), user: installFake(User) });
});
after(async () => {
  Object.values(fakes).forEach((f) => f.restore());
  await rm(docsDir, { recursive: true, force: true });
});
beforeEach(() => {
  Object.values(fakes).forEach((f) => f.reset());
  resetAccountingCache();
  resetInvoiceCache();
});

const business = () => svc.saveSettings({ companyName: 'NutriGold', gstin: '27AAAAA0000A1Z5', state: 'Maharashtra', defaultGstRate: 5 });
const product = (extra = {}) => fakes.product.seed({ name: 'Item', price: 1000, stock: 10, image: 'x', category: 'Nuts', description: 'd', ...extra });
let n = 0;
function sale({ items, discount = 0, state = 'Maharashtra', tax, refund } = {}) {
  n += 1;
  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const order = fakes.order.seed({
    userId: fakes.user.seed({ name: 'Asha', email: `a${n}@example.com`, password: 'x'.repeat(10) })._id,
    items,
    subtotal,
    deliveryFee: 0,
    discount,
    total: subtotal - discount,
    ...(tax ? { tax } : {}),
    shippingAddress: { fullName: 'Asha', phone: '9999999999', pincode: '411001', city: 'Pune', state, street: '1 Rd' },
    orderStatus: 'Confirmed'
  });
  fakes.payment.seed({ razorpayOrderId: `o${n}`, razorpayPaymentId: `p${n}`, amount: order.total, status: 'captured', orderId: order._id, ...(refund ? { refundStatus: 'processed', refundAmount: refund, refundProcessedAt: new Date() } : {}) });
  return order;
}
const closing = async (code) => (await svc.trialBalance({})).rows.find((r) => r.code === code)?.closing ?? 0;

describe('GST in the ledger', () => {
  it('splits a sale into revenue and GST after the coupon, using each product’s own rate', async () => {
    await business();
    const own = product({ gstRate: 12 });
    const plain = product();
    sale({ items: [{ productId: own._id, quantity: 1, unitPrice: 1000 }, { productId: plain._id, quantity: 1, unitPrice: 1000 }], discount: 200 });
    await syncSalesAndRefunds({ force: true });
    // each line is 900 after the coupon: 12% inside 900 = 96.43, 5% inside 900 = 42.86
    assert.equal(await closing('1010'), 1800);
    assert.equal(await closing('2200'), -69.64);
    assert.equal(await closing('2210'), -69.65);
    assert.equal(await closing('4000'), -1660.71);
    const health = await svc.health();
    assert.ok(health.checks.find((c) => c.key === 'sales_tally').ok);
  });

  it('books IGST for another state and gives back the same share on a part refund', async () => {
    await business();
    sale({ items: [{ productId: product()._id, quantity: 1, unitPrice: 1050 }], state: 'Karnataka', refund: 525 });
    await syncSalesAndRefunds({ force: true });
    assert.equal(await closing('2220'), -25); // 50 collected, 25 returned
    assert.equal(await closing('4000'), -1000);
    assert.equal(await closing('4100'), 500);
    const health = await svc.health();
    assert.ok(health.checks.find((c) => c.key === 'refunds_tally').ok);
  });

  it('follows the GST saved on the order even if the store rate changes later', async () => {
    await business();
    sale({
      items: [{ productId: product()._id, quantity: 1, unitPrice: 1120, gstRate: 12 }],
      tax: { registered: true, interState: false, taxable: 1000, cgst: 60, sgst: 60, igst: 0 }
    });
    await svc.saveSettings({ companyName: 'NutriGold', gstin: '27AAAAA0000A1Z5', state: 'Maharashtra', defaultGstRate: 18 });
    await syncSalesAndRefunds({ force: true });
    assert.equal(await closing('2200'), -60);
    await inv.syncInvoices({ force: true });
    const invoice = fakes.Invoice.store[0];
    assert.equal(invoice.cgst, 60);
    assert.equal(invoice.subtotal, 1120);
  });

  it('charges no GST when the store has no GSTIN', async () => {
    sale({ items: [{ productId: product()._id, quantity: 1, unitPrice: 500 }] });
    await syncSalesAndRefunds({ force: true });
    assert.equal(await closing('4000'), -500);
    assert.equal(await closing('2200'), 0);
    assert.equal((await payments.taxPreview({ items: [{ quantity: 1, unitPrice: 500 }] })).registered, false);
  });

  it('previews the GST inside a cart at checkout', async () => {
    await business();
    const own = product({ gstRate: 18 });
    const tax = await payments.taxPreview({ items: [{ productId: String(own._id), quantity: 1, unitPrice: 1180 }], discount: 590, state: 'Goa' });
    assert.deepEqual([tax.registered, tax.interState, tax.taxable, tax.igst], [true, true, 500, 90]);
  });

  it('the account pop-up has a beginning balance, the invoice or bill behind each row, and totals', async () => {
    await business();
    await svc.postManual({ date: '2025-01-15', memo: 'Capital', lines: [{ account: '1010', debit: 100 }, { account: '3000', credit: 100 }] });
    sale({ items: [{ productId: product()._id, quantity: 1, unitPrice: 1050 }] });
    await inv.syncInvoices({ force: true });
    const ledger = await svc.accountLedger('1010', { from: '2025-02-01' });
    assert.equal(ledger.opening, 100);
    assert.equal(ledger.totalDebit, 1050);
    assert.equal(ledger.closing, 1150);
    assert.equal(ledger.rows[0].sourceType, 'sale');
    assert.match(ledger.rows[0].reference, /^NG\//);
  });
});
