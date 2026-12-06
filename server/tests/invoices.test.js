// Customer tax invoices and business settings: GST maths, numbering, storage, access.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'invoice-docs-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: Order } = await import('../src/modules/orders/orders.model.js');
const { default: Product } = await import('../src/modules/products/products.model.js');
const { default: User } = await import('../src/modules/users/users.model.js');
const { default: svc } = await import('../src/modules/accounting/accounting.service.js');
const { default: inv, resetInvoiceCache } = await import('../src/modules/accounting/invoices.service.js');
const gst = await import('../src/modules/accounting/gst.math.js');
const { requirePermission } = await import('../src/middlewares/auth.middleware.js');
const { default: accessService } = await import('../src/modules/access/access.service.js');
const { SYSTEM_GROUPS, ALL_PERMISSIONS } = await import('../src/modules/access/permissions.catalog.js');

const oid = (n) => String(n).padStart(24, '0');
const fakes = {};
before(() => {
  fakes.invoice = installFake(models.Invoice, { unique: ['orderId', 'invoiceNo'] });
  fakes.settings = installFake(models.FinanceSettings);
  fakes.doc = installFake(models.FinanceDocument);
  fakes.counter = installFake(models.Counter);
  fakes.payment = installFake(Payment);
  fakes.order = installFake(Order);
  fakes.product = installFake(Product);
  fakes.user = installFake(User);
});
after(async () => {
  Object.values(fakes).forEach((f) => f.restore());
  await rm(docsDir, { recursive: true, force: true });
});
beforeEach(async () => {
  Object.values(fakes).forEach((f) => f.reset());
  await rm(docsDir, { recursive: true, force: true });
  resetInvoiceCache();
});

const business = (extra = {}) => svc.saveSettings({ companyName: 'NutriGold', gstin: '33AAAAA0000A1Z5', state: 'Tamil Nadu', defaultGstRate: 5, invoicePrefix: 'ng', ...extra });
const almonds = (extra = {}) =>
  fakes.product.seed({ name: 'Almonds', price: 500, stock: 10, image: 'x', category: 'Nuts', description: 'd', hsnCode: '080212', ...extra });
let n = 0;
async function paidOrder({ state = 'Tamil Nadu', status = 'Confirmed', paid = true, product = almonds(), qty = 2, price = 500, delivery = 0, discount = 0 } = {}) {
  n += 1;
  const user = fakes.user.seed({ name: 'Asha', email: `asha${n}@example.com`, password: 'x'.repeat(10) });
  const order = fakes.order.seed({
    userId: user._id,
    items: [{ productId: product._id, quantity: qty, unitPrice: price, variantWeight: '250g' }],
    subtotal: qty * price,
    deliveryFee: delivery,
    discount,
    total: qty * price + delivery - discount,
    shippingAddress: { fullName: 'Asha Rao', phone: '9999999999', pincode: '600001', city: 'Chennai', state, street: '1 Main Rd' },
    orderStatus: status
  });
  if (paid) fakes.payment.seed({ razorpayOrderId: `order_${n}`, razorpayPaymentId: `pay_${n}`, amount: order.total, status: 'captured', orderId: order._id });
  return order;
}

describe('GST maths', () => {
  it('allocate splits to the paisa and always adds back up', () => {
    for (const [amount, weights] of [[100, [1, 1, 1]], [1, [5, 3]], [999, [7, 11, 13, 2]], [0, [1, 2]]]) {
      assert.equal(gst.allocate(amount, weights).reduce((s, x) => s + x, 0), amount);
    }
    assert.deepEqual(gst.allocate(100, [1, 1, 1]), [34, 33, 33]);
  });

  it('carves 5% GST out of an inclusive price and splits it CGST/SGST within the state', () => {
    const r = gst.computeInvoice({ items: [{ name: 'A', quantity: 2, unitPrice: 500, gstRate: 5 }], total: 1000, interState: false });
    assert.equal(r.taxable, 952.38);
    assert.equal(r.cgst + r.sgst, 47.62);
    assert.equal(r.cgst, 23.81);
    assert.equal(Math.round((r.taxable + r.cgst + r.sgst + r.igst) * 100), r.total * 100);
    assert.equal(r.total, 1000);
  });

  it('uses IGST for another state', () => {
    const r = gst.computeInvoice({ items: [{ name: 'A', quantity: 2, unitPrice: 500, gstRate: 5 }], total: 1000, interState: true });
    assert.equal(r.igst, 47.62);
    assert.equal(r.cgst + r.sgst, 0);
  });

  it('spreads delivery and discount over the lines and always matches what the customer paid', () => {
    const r = gst.computeInvoice({
      items: [{ name: 'A', quantity: 1, unitPrice: 333.33, gstRate: 5 }, { name: 'B', quantity: 3, unitPrice: 199.99, gstRate: 12 }],
      deliveryFee: 49,
      discount: 77.77,
      total: 333.33 + 599.97 + 49 - 77.77
    });
    assert.equal(r.total, Math.round((333.33 + 599.97 + 49 - 77.77) * 100) / 100);
    assert.equal(Math.round((r.taxable + r.cgst + r.sgst + r.igst) * 100), Math.round(r.total * 100));
    assert.equal(r.lines[0].gstRate, 5);
    assert.equal(r.lines[1].gstRate, 12);
  });

  it('charges no GST when the seller is not registered, and falls back to the default rate', () => {
    const none = gst.computeInvoice({ items: [{ name: 'A', quantity: 1, unitPrice: 105, gstRate: 5 }], total: 105, registered: false });
    assert.equal(none.cgst + none.sgst + none.igst, 0);
    assert.equal(none.taxable, 105);
    const dflt = gst.computeInvoice({ items: [{ name: 'A', quantity: 1, unitPrice: 112, gstRate: null }], total: 112, defaultRate: 12 });
    assert.equal(dflt.taxable, 100);
  });

  it('knows the financial year, and compares states loosely', () => {
    assert.equal(gst.financialYear(new Date('2026-03-31T10:00:00Z')), '2025-26');
    assert.equal(gst.financialYear(new Date('2026-04-01T10:00:00Z')), '2026-27');
    assert.equal(gst.normState(' TAMIL  nadu '), gst.normState('Tamil Nadu'));
    assert.ok(gst.GSTIN_PATTERN.test('33AAAAA0000A1Z5'));
    assert.ok(!gst.GSTIN_PATTERN.test('33AAAAA0000A1'));
  });
});

describe('business & legal settings', () => {
  it('saves GSTIN, PAN, FSSAI, other licences and invoice wording, normalised', async () => {
    const s = await svc.saveSettings({
      companyName: 'NutriGold', legalName: 'NutriGold Foods LLP', gstin: ' 33aaaaa0000a1z5 ', pan: 'aaaaa0000a', state: 'Tamil Nadu', defaultGstRate: 5,
      fssaiNumber: '12345678901234', fssaiExpiry: '2027-06-30', invoicePrefix: 'ng-1!',
      licences: [{ name: 'Shop & Establishment', number: 'SE/77', validTill: '2028-01-01' }], invoiceTerms: 'No returns on opened packs.'
    });
    assert.equal(s.gstin, '33AAAAA0000A1Z5');
    assert.equal(s.pan, 'AAAAA0000A');
    assert.equal(s.fssaiExpiry, '2027-06-30');
    assert.equal(s.invoicePrefix, 'NG1');
    assert.equal(s.licences.length, 1);
    assert.equal(s.licences[0].validTill, '2028-01-01');
  });

  it('refuses malformed numbers', async () => {
    await assert.rejects(svc.saveSettings({ gstin: '12345' }), /GSTIN/);
    await assert.rejects(svc.saveSettings({ pan: 'xyz' }), /PAN/);
    await assert.rejects(svc.saveSettings({ fssaiNumber: '123' }), /14 digits/);
    await assert.rejects(svc.saveSettings({ defaultGstRate: 90 }), /between 0 and 40/);
    await assert.rejects(svc.saveSettings({ licences: [{ name: '', number: '1' }] }), /name/);
    await assert.rejects(svc.saveSettings({ fssaiExpiry: 'never' }), /date/);
  });

  it('is its own permission: only people holding it (and super admin) can open it', async () => {
    const check = async (perms, role = 'staff') => {
      const real = accessService.resolveForUser;
      accessService.resolveForUser = async () => ({ unrestricted: ['admin', 'superadmin'].includes(role), permissions: perms, group: null });
      try {
        let outcome;
        await requirePermission('accounting.settings')({ user: { userId: oid(9), role } }, {}, (e) => (outcome = e || 'ok'));
        return outcome === 'ok' ? 'ok' : outcome.statusCode;
      } finally {
        accessService.resolveForUser = real;
      }
    };
    assert.equal(await check(['accounting.view', 'accounting.reports', 'accounting.purchases', 'accounting.journal']), 403);
    assert.equal(await check(['accounting.settings']), 'ok');
    assert.equal(await check([], 'superadmin'), 'ok');
    assert.ok(ALL_PERMISSIONS.includes('accounting.settings'));
    assert.ok(SYSTEM_GROUPS.find((g) => g.key === 'finance_admin').permissions.includes('accounting.settings'));
    for (const g of SYSTEM_GROUPS.filter((x) => x.key !== 'finance_admin')) assert.ok(!g.permissions.includes('accounting.settings'), g.key);
  });
});

describe('issuing invoices', () => {
  it('issues a numbered GST invoice from the order, and stores the PDF in the finance folder', async () => {
    await business();
    const order = await paidOrder({ product: almonds({ gstRate: 5 }) });
    const invoice = await inv.issueInvoice(String(order._id));
    assert.match(invoice.invoiceNo, /^NG\/\d{4}-\d{2}\/00001$/);
    assert.equal(invoice.taxInvoice, true);
    assert.equal(invoice.interState, false);
    assert.equal(invoice.total, 1000);
    assert.equal(invoice.cgst, 23.81);
    assert.equal(invoice.items[0].hsn, '080212');
    assert.equal(invoice.items[0].name, 'Almonds (250g)');
    assert.equal(invoice.seller.gstin, '33AAAAA0000A1Z5');
    assert.equal(invoice.buyer.name, 'Asha Rao');
    assert.ok(invoice.documentId);
    assert.equal((await readdir(docsDir)).length, 1);
    const file = await inv.readInvoiceFile(invoice);
    assert.equal(file.buffer.subarray(0, 5).toString(), '%PDF-');
  });

  it('is idempotent: the same order always gets the same invoice and no number is wasted', async () => {
    await business();
    const a = await paidOrder();
    const b = await paidOrder();
    const first = await inv.issueInvoice(String(a._id));
    const again = await inv.issueInvoice(String(a._id));
    assert.equal(again.invoiceNo, first.invoiceNo);
    assert.equal((await readdir(docsDir)).length, 1);
    const second = await inv.issueInvoice(String(b._id));
    assert.match(second.invoiceNo, /00002$/);
  });

  it('two requests for the same order at once make one invoice', async () => {
    await business();
    const order = await paidOrder();
    const [x, y] = await Promise.all([inv.issueInvoice(String(order._id)), inv.issueInvoice(String(order._id))]);
    assert.equal(x.invoiceNo, y.invoiceNo);
    assert.equal(fakes.invoice.store.length, 1);
    assert.equal(fakes.counter.store.find((c) => c._id.startsWith('invoice:')).seq, 1);
  });

  it('uses IGST for another state, the product rate over the default, and no tax when not registered', async () => {
    await business();
    const inter = await inv.issueInvoice(String((await paidOrder({ state: 'Karnataka', product: almonds({ gstRate: 12 }) }))._id));
    assert.equal(inter.interState, true);
    assert.equal(inter.igst, 107.14); // 1000 − 1000/1.12
    assert.equal(inter.items[0].gstRate, 12);
    const dflt = await inv.issueInvoice(String((await paidOrder({ product: almonds() }))._id));
    assert.equal(dflt.items[0].gstRate, 5); // falls back to the default
    await svc.saveSettings({ companyName: 'NutriGold', state: 'Tamil Nadu', gstin: '' });
    const plain = await inv.issueInvoice(String((await paidOrder())._id));
    assert.equal(plain.taxInvoice, false);
    assert.equal(plain.cgst + plain.sgst + plain.igst, 0);
  });

  it('refuses unpaid and cancelled orders, and asks for the state when registered', async () => {
    await business();
    await assert.rejects(inv.issueInvoice(String((await paidOrder({ paid: false }))._id)), /payment is complete/);
    await assert.rejects(inv.issueInvoice(String((await paidOrder({ status: 'Cancelled' }))._id)), /cancelled/);
    await assert.rejects(inv.issueInvoice('nope'), /Invalid order/);
    await business({ state: '' });
    await assert.rejects(inv.issueInvoice(String((await paidOrder())._id)), /Set your state/);
  });

  it('an invoice never changes after it is issued, even when the business details do', async () => {
    await business();
    const order = await paidOrder();
    const first = await inv.issueInvoice(String(order._id));
    await business({ gstin: '27AAAAA0000A1Z5', state: 'Maharashtra', legalName: 'Someone Else' });
    const later = await inv.issueInvoice(String(order._id));
    assert.equal(later.seller.gstin, '33AAAAA0000A1Z5');
    assert.equal(later.invoiceNo, first.invoiceNo);
  });

  it('rebuilds the file from the saved figures if the stored PDF has gone missing', async () => {
    await business();
    const invoice = await inv.issueInvoice(String((await paidOrder())._id));
    await rm(docsDir, { recursive: true, force: true });
    const file = await inv.readInvoiceFile(invoice);
    assert.equal(file.buffer.subarray(0, 5).toString(), '%PDF-');
  });
});

describe('invoice list, sync and GST register', () => {
  it('sync issues invoices for paid orders only, and reports what it could not do', async () => {
    await business();
    await paidOrder();
    await paidOrder();
    await paidOrder({ paid: false });
    await paidOrder({ status: 'Cancelled' });
    const r = await inv.syncInvoices({ force: true });
    assert.equal(r.issued, 2);
    assert.equal((await inv.syncInvoices({ force: true })).issued, 0);
    await business({ state: '' });
    await paidOrder();
    const bad = await inv.syncInvoices({ force: true });
    assert.equal(bad.problems.length, 1);
    assert.match(bad.problems[0].reason, /state/);
  });

  it('lists with totals, filters by search, and exports a formula-safe register', async () => {
    await business();
    await paidOrder();
    const sneaky = await paidOrder({ state: 'Karnataka' });
    fakes.order.store.find((o) => String(o._id) === String(sneaky._id)).shippingAddress.fullName = '=HYPERLINK("http://x")';
    const list = await inv.listInvoices({});
    assert.equal(list.total, 2);
    assert.equal(list.totals.total, 2000);
    assert.equal(list.totals.igst, 47.62);
    assert.equal(list.totals.cgst, 23.81);
    assert.equal((await inv.listInvoices({ q: 'karnataka-nobody' })).total, 0);
    const csv = await inv.exportInvoicesCsv({});
    assert.match(csv, /Invoice no,Date,Order,Customer/);
    assert.match(csv, /'=HYPERLINK/);
    assert.equal(csv.trim().split('\r\n').length, 3);
  });
});
