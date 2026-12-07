// Accounting service: auto-posting, reversals, purchase orders, bills & payments, documents, health check, access.
// Models are replaced by in-memory fakes (tests/helpers/fakeModel.js); no database needed.
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-docs-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds } = await import('../src/modules/accounting/accounting.service.js');
const { default: accessService } = await import('../src/modules/access/access.service.js');
const { requirePermission } = await import('../src/middlewares/auth.middleware.js');
const { ALL_PERMISSIONS, SYSTEM_GROUPS } = await import('../src/modules/access/permissions.catalog.js');

const fakes = {};
const oid = (n) => String(n).padStart(24, '0');
const USER = oid(77);

before(() => {
  fakes.account = installFake(models.Account, { unique: ['code'] });
  fakes.journal = installFake(models.JournalEntry, { unique: ['entryNo', 'sourceKey'] });
  fakes.vendor = installFake(models.Vendor);
  fakes.po = installFake(models.PurchaseOrder, { unique: ['poNumber'] });
  fakes.bill = installFake(models.Bill, { unique: ['billNumber'] });
  fakes.doc = installFake(models.FinanceDocument);
  fakes.settings = installFake(models.FinanceSettings);
  fakes.counter = installFake(models.Counter);
  fakes.payment = installFake(Payment);
  fakes.invoice = installFake(models.Invoice);
});
after(async () => {
  Object.values(fakes).forEach((f) => f.restore());
  await rm(docsDir, { recursive: true, force: true });
});
beforeEach(async () => {
  Object.values(fakes).forEach((f) => f.reset());
  await rm(docsDir, { recursive: true, force: true }); // each test starts with an empty folder
  resetAccountingCache();
  // force the one-time account seeding + throttled sync to start fresh
  await syncSalesAndRefunds({ force: true });
});

const payment = (n, amount, extra = {}) =>
  resetAccountingCache() ||
  fakes.payment.seed({ razorpayOrderId: `order_${n}`, razorpayPaymentId: `pay_${n}`, amount, status: 'captured', ...extra });
const vendor = () => fakes.vendor.seed({ name: 'Kashmir Farms' });
const balanceOf = async (code) => (await svc.listAccounts()).find((a) => a.code === code).balance;

describe('auto-posting of sales and refunds', () => {
  it('posts each captured payment once: bank debit, sales credit', async () => {
    payment(1, 1200);
    payment(2, 800);
    payment(3, 500, { status: 'failed' }); // never captured → no entry
    assert.deepEqual(await syncSalesAndRefunds({ force: true }), { sales: 2, refunds: 0, skipped: false });
    assert.deepEqual(await syncSalesAndRefunds({ force: true }), { sales: 0, refunds: 0, skipped: false }); // idempotent
    assert.equal(await balanceOf('4000'), 2000);
    assert.equal(await balanceOf('1010'), 2000);
    assert.equal(fakes.journal.store.length, 2);
  });

  it('posts a processed refund, and nothing for refunds that are only requested', async () => {
    payment(1, 1000, { refundStatus: 'processed', refundAmount: 400, refundProcessedAt: new Date() });
    payment(2, 900, { refundStatus: 'requested', refundAmount: 0 });
    payment(3, 700, { refundStatus: 'rejected' });
    await syncSalesAndRefunds({ force: true });
    assert.equal(await balanceOf('4100'), -400); // reduces income
    assert.equal(await balanceOf('1010'), 1000 + 900 + 700 - 400);
    const refund = fakes.journal.store.filter((e) => e.sourceType === 'refund');
    assert.equal(refund.length, 1);
  });

  it('a refund that completes later is posted on the next sync, still once', async () => {
    const p = payment(1, 1000);
    await syncSalesAndRefunds({ force: true });
    Object.assign(fakes.payment.store.find((x) => String(x._id) === String(p._id)), { refundStatus: 'processed', refundAmount: 1000, refundProcessedAt: new Date() });
    await syncSalesAndRefunds({ force: true });
    await syncSalesAndRefunds({ force: true });
    assert.equal(await balanceOf('4100'), -1000);
    assert.equal(fakes.journal.store.filter((e) => e.sourceType === 'refund').length, 1);
  });

  it('two syncs at the same moment never double-post', async () => {
    payment(1, 500);
    payment(2, 500);
    await Promise.all([syncSalesAndRefunds({ force: true }), syncSalesAndRefunds({ force: true })]);
    assert.equal(fakes.journal.store.filter((e) => e.sourceType === 'sale').length, 2);
    assert.equal(await balanceOf('4000'), 1000);
  });
});

describe('manual journal entries', () => {
  it('posts a balanced entry and refuses an unbalanced one', async () => {
    const e = await svc.postManual({ date: '2026-04-01', memo: 'Owner capital', lines: [{ account: '1010', debit: 50000 }, { account: '3000', credit: 50000 }] }, USER);
    assert.equal(e.total, 50000);
    await assert.rejects(
      svc.postManual({ memo: 'oops', lines: [{ account: '1010', debit: 100 }, { account: '3000', credit: 90 }] }, USER),
      /must be equal/
    );
    assert.equal(fakes.journal.store.length, 1);
    assert.equal(await balanceOf('3000'), 50000);
  });

  it('needs a description and an active, existing account', async () => {
    const lines = [{ account: '1010', debit: 10 }, { account: '3000', credit: 10 }];
    await assert.rejects(svc.postManual({ memo: '  ', lines }, USER), /description/);
    await assert.rejects(svc.postManual({ memo: 'x', lines: [{ account: '1010', debit: 10 }, { account: '8888', credit: 10 }] }, USER), /does not exist/);
    await svc.createAccount({ code: '5900', name: 'Misc', type: 'expense' });
    const acc = fakes.account.store.find((a) => a.code === '5900');
    await svc.updateAccount(String(acc._id), { isActive: false });
    await assert.rejects(svc.postManual({ memo: 'x', lines: [{ account: '5900', debit: 10 }, { account: '1000', credit: 10 }] }, USER), /does not exist/);
  });

  it('numbers entries one after another', async () => {
    const a = await svc.postManual({ memo: 'a', lines: [{ account: '1000', debit: 1 }, { account: '3000', credit: 1 }] }, USER);
    const b = await svc.postManual({ memo: 'b', lines: [{ account: '1000', debit: 1 }, { account: '3000', credit: 1 }] }, USER);
    assert.equal(b.entryNo, a.entryNo + 1);
  });
});

describe('reversing mistakes', () => {
  const post = (amount = 300) => svc.postManual({ memo: 'wrong', lines: [{ account: '5100', debit: amount }, { account: '1000', credit: amount }] }, USER);

  it('mirrors the entry, links both, and nets to zero', async () => {
    const e = await post();
    const r = await svc.reverse(String(e._id), { reason: 'typo' }, USER);
    assert.equal(r.reversalOf.toString(), String(e._id));
    assert.equal(await balanceOf('5100'), 0);
    assert.equal(await balanceOf('1000'), 0);
    const original = fakes.journal.store.find((x) => String(x._id) === String(e._id));
    assert.equal(String(original.reversedBy), String(r._id));
    assert.equal(fakes.journal.store.length, 2); // history is kept, never deleted
  });

  it('cannot be reversed twice, even at the same moment', async () => {
    const e = await post();
    const results = await Promise.allSettled([svc.reverse(String(e._id), {}, USER), svc.reverse(String(e._id), {}, USER)]);
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal(await balanceOf('5100'), 0);
    await assert.rejects(svc.reverse(String(e._id), {}, USER), /already been reversed/);
  });

  it('a reversal itself cannot be reversed', async () => {
    const e = await post();
    const r = await svc.reverse(String(e._id), {}, USER);
    await assert.rejects(svc.reverse(String(r._id), {}, USER), /already a reversal/);
  });

  it('auto-posted entries must be fixed at the source', async () => {
    payment(1, 100);
    await syncSalesAndRefunds({ force: true });
    const sale = fakes.journal.store.find((x) => x.sourceType === 'sale');
    await assert.rejects(svc.reverse(String(sale._id), {}, USER), /follow their source/);
  });
});

describe('chart of accounts', () => {
  it('seeds the built-in accounts and rejects bad or duplicate codes', async () => {
    assert.ok((await svc.listAccounts()).length >= 11);
    await assert.rejects(svc.createAccount({ code: '12', name: 'x', type: 'asset' }), /4 to 6 digits/);
    await assert.rejects(svc.createAccount({ code: '1000', name: 'dup', type: 'asset' }), /already exists/);
    await assert.rejects(svc.createAccount({ code: '7000', name: 'x', type: 'banana' }), /normal balance/);
    const a = await svc.createAccount({ code: '7000', name: 'Marketing', type: 'expense' });
    assert.equal(a.type, 'expense');
  });
  it('built-in accounts cannot be switched off', async () => {
    const cash = fakes.account.store.find((a) => a.code === '1000');
    await assert.rejects(svc.updateAccount(String(cash._id), { isActive: false }), /cannot be switched off/);
  });
});

describe('purchase orders', () => {
  const items = [{ description: 'Almonds', quantity: 10, unit: 'kg', unitCost: 700 }, { description: 'Cashews', quantity: 5.5, unitCost: 900.5 }];

  it('creates a numbered draft with the right total', async () => {
    const v = vendor();
    const po = await svc.createPurchaseOrder({ vendorId: String(v._id), items }, USER);
    assert.equal(po.poNumber, 'PO-0001');
    assert.equal(po.status, 'draft');
    assert.equal(po.total, 10 * 700 + 5.5 * 900.5);
    assert.equal((await svc.createPurchaseOrder({ vendorId: String(v._id), items }, USER)).poNumber, 'PO-0002');
  });

  it('validates vendor, items and dates', async () => {
    const v = vendor();
    await assert.rejects(svc.createPurchaseOrder({ vendorId: 'nope', items }, USER), /active vendor/);
    await assert.rejects(svc.createPurchaseOrder({ vendorId: String(v._id), items: [] }, USER), /at least one item/);
    await assert.rejects(svc.createPurchaseOrder({ vendorId: String(v._id), items: [{ description: 'x', quantity: 0, unitCost: 1 }] }, USER), /quantity/);
    await assert.rejects(svc.createPurchaseOrder({ vendorId: String(v._id), items: [{ description: 'x', quantity: 1, unitCost: -1 }] }, USER), /rate/);
    await assert.rejects(svc.createPurchaseOrder({ vendorId: String(v._id), items, orderDate: '2026-05-10', expectedDate: '2026-05-01' }, USER), /Expected date/);
  });

  it('draft → approved writes the PO document into the finance folder; edits stop after approval', async () => {
    const v = vendor();
    const po = await svc.createPurchaseOrder({ vendorId: String(v._id), items }, USER);
    await svc.updatePurchaseOrder(String(po._id), { items: [{ description: 'Almonds', quantity: 1, unitCost: 100 }] });
    const { po: approved, document } = await svc.approvePurchaseOrder(String(po._id), USER);
    assert.equal(approved.status, 'approved');
    assert.equal(approved.total, 100);
    assert.equal(document.kind, 'purchase_order');
    assert.equal(document.generated, true);
    assert.equal((await readdir(docsDir)).length, 1);
    await assert.rejects(svc.updatePurchaseOrder(String(po._id), { items }), /draft/);
    await assert.rejects(svc.approvePurchaseOrder(String(po._id), USER), /draft/);
  });

  it('follows the lifecycle: approved → received → billed, and cancellation rules', async () => {
    const v = vendor();
    const mk = async () => svc.createPurchaseOrder({ vendorId: String(v._id), items: [{ description: 'Dates', quantity: 2, unitCost: 250 }] }, USER);
    const po = await mk();
    await assert.rejects(svc.receivePurchaseOrder(String(po._id)), /approved/);
    await svc.approvePurchaseOrder(String(po._id), USER);
    assert.equal((await svc.receivePurchaseOrder(String(po._id))).status, 'received');
    const bill = await svc.billPurchaseOrder(String(po._id), { vendorInvoiceNo: 'INV-9' }, USER);
    assert.equal(bill.total, 500);
    assert.equal(fakes.po.store[0].status, 'billed');
    assert.equal(String(fakes.po.store[0].billId), String(bill._id));
    await assert.rejects(svc.billPurchaseOrder(String(po._id), {}, USER), /approved or received/);
    await assert.rejects(svc.cancelPurchaseOrder(String(po._id)), /cannot be cancelled/);

    const other = await mk();
    assert.equal((await svc.cancelPurchaseOrder(String(other._id))).status, 'cancelled');
    await assert.rejects(svc.approvePurchaseOrder(String(other._id), USER), /draft/);
  });
});

describe('vendor bills and payments', () => {
  const mkBill = (v, extra = {}) =>
    svc.createBill({ vendorId: String(v._id), vendorInvoiceNo: 'V-1', lines: [{ description: 'Almonds', quantity: 10, unitCost: 700 }], ...extra }, USER);

  it('a bill debits inventory and credits payables', async () => {
    const bill = await mkBill(vendor());
    assert.equal(bill.billNumber, 'BILL-0001');
    assert.equal(bill.total, 7000);
    assert.equal(await balanceOf('1200'), 7000);
    assert.equal(await balanceOf('2000'), 7000);
    assert.ok(bill.entryId);
  });

  it('splits across cost accounts and rejects non-cost accounts', async () => {
    const v = vendor();
    const bill = await svc.createBill(
      { vendorId: String(v._id), lines: [{ description: 'Stock', quantity: 1, unitCost: 600 }, { description: 'Boxes', quantity: 4, unitCost: 25, account: '5200' }] },
      USER
    );
    assert.equal(bill.total, 700);
    assert.equal(await balanceOf('5200'), 100);
    await assert.rejects(svc.createBill({ vendorId: String(v._id), lines: [{ description: 'x', quantity: 1, unitCost: 5, account: '4000' }] }, USER), /asset or expense/);
    await assert.rejects(svc.createBill({ vendorId: String(v._id), lines: [] }, USER), /at least one/);
    await assert.rejects(svc.createBill({ vendorId: String(v._id), billDate: '2026-05-10', dueDate: '2026-05-01', lines: [{ description: 'x', quantity: 1, unitCost: 5 }] }, USER), /Due date/);
    assert.equal(fakes.bill.store.length, 1, 'failed bills leave nothing behind');
  });

  it('part-pays then fully pays; each payment debits payables, credits bank/cash, and writes a voucher', async () => {
    const bill = await mkBill(vendor());
    const first = await svc.payBill(String(bill._id), { amount: 2000, method: 'bank', reference: 'UTR1' }, USER);
    assert.equal(first.bill.status, 'partial');
    assert.equal(first.bill.paid, 2000);
    assert.equal(first.document.kind, 'payment_voucher');
    assert.equal(await balanceOf('1010'), -2000);
    assert.equal(await balanceOf('2000'), 5000);
    const second = await svc.payBill(String(bill._id), { amount: 5000, method: 'cash' }, USER);
    assert.equal(second.bill.status, 'paid');
    assert.equal(await balanceOf('1000'), -5000);
    assert.equal(await balanceOf('2000'), 0);
    assert.equal(second.bill.payments.length, 2);
    assert.ok(second.bill.payments.every((p) => p.entryId && p.documentId));
    assert.equal((await readdir(docsDir)).length, 3); // the bill record + two vouchers
  });

  it('creating a bill saves a bill record PDF in the finance folder, linked to the bill', async () => {
    const bill = await mkBill(vendor());
    const docs = await svc.listDocuments({ linkedType: 'bill', linkedId: String(bill._id) });
    assert.equal(docs.length, 1);
    assert.equal(docs[0].kind, 'bill');
    assert.equal(docs[0].generated, true);
    const { buffer } = await svc.openDocument(String(docs[0]._id));
    assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
  });

  it('refuses overpayment, zero, paying a paid bill, and paying a void bill', async () => {
    const bill = await mkBill(vendor());
    await assert.rejects(svc.payBill(String(bill._id), { amount: 7000.01 }, USER), /at most 7000/);
    await assert.rejects(svc.payBill(String(bill._id), { amount: 0 }, USER), /Enter the amount/);
    await svc.payBill(String(bill._id), { amount: 7000 }, USER);
    await assert.rejects(svc.payBill(String(bill._id), { amount: 1 }, USER), /already paid/);
    const other = await mkBill(vendor());
    await svc.voidBill(String(other._id), USER);
    await assert.rejects(svc.payBill(String(other._id), { amount: 1 }, USER), /void/);
  });

  it('two payments at the same moment cannot pay the same money twice', async () => {
    const bill = await mkBill(vendor());
    const results = await Promise.allSettled([
      svc.payBill(String(bill._id), { amount: 7000 }, USER),
      svc.payBill(String(bill._id), { amount: 7000 }, USER)
    ]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await balanceOf('2000'), 0);
    assert.equal(await balanceOf('1010'), -7000);
  });

  it('voiding an unpaid bill reverses its entry; a part-paid bill cannot be voided', async () => {
    const v = vendor();
    const a = await mkBill(v);
    await svc.voidBill(String(a._id), USER);
    assert.equal(await balanceOf('2000'), 0);
    assert.equal(await balanceOf('1200'), 0);
    const b = await mkBill(v);
    await svc.payBill(String(b._id), { amount: 10 }, USER);
    await assert.rejects(svc.voidBill(String(b._id), USER), /Only unpaid/);
  });

  it('voiding a billed purchase order bill puts the PO back to received', async () => {
    const v = vendor();
    const po = await svc.createPurchaseOrder({ vendorId: String(v._id), items: [{ description: 'Dates', quantity: 1, unitCost: 100 }] }, USER);
    await svc.approvePurchaseOrder(String(po._id), USER);
    const bill = await svc.billPurchaseOrder(String(po._id), {}, USER);
    await svc.voidBill(String(bill._id), USER);
    assert.equal(fakes.po.store[0].status, 'received');
    assert.equal(fakes.po.store[0].billId, null);
  });

  it('payables ageing counts only what is still owed', async () => {
    const v = vendor();
    const bill = await mkBill(v, { billDate: '2026-01-01', dueDate: '2026-01-31' });
    await svc.payBill(String(bill._id), { amount: 1000 }, USER);
    const aging = await svc.payablesAging();
    assert.equal(aging.total, 6000);
    assert.equal(aging.buckets.d90plus, 6000);
  });
});

describe('reports tie out', () => {
  it('trial balance and balance sheet balance after a realistic month', async () => {
    const v = vendor();
    await svc.postManual({ memo: 'Capital', lines: [{ account: '1010', debit: 100000 }, { account: '3000', credit: 100000 }] }, USER);
    const bill = await svc.createBill({ vendorId: String(v._id), lines: [{ description: 'Stock', quantity: 10, unitCost: 1000 }] }, USER);
    await svc.payBill(String(bill._id), { amount: 4000, method: 'bank' }, USER);
    payment(1, 5000, { refundStatus: 'processed', refundAmount: 1000, refundProcessedAt: new Date() });
    payment(2, 3000);
    await svc.postManual({ memo: 'Rent', lines: [{ account: '5100', debit: 1500 }, { account: '1000', credit: 1500 }] }, USER);

    const tb = await svc.trialBalance({});
    assert.equal(tb.balanced, true);
    const bs = await svc.balanceSheet({});
    assert.equal(bs.balanced, true);
    const pl = await svc.profitAndLoss({});
    assert.equal(pl.income.total, 8000 - 1000);
    assert.equal(pl.netProfit, 7000 - 1500);
    assert.equal(bs.equity.total, 100000 + pl.netProfit);
  });

  it('respects the as-of date and the P&L period', async () => {
    await svc.postManual({ date: '2026-01-10', memo: 'Jan', lines: [{ account: '5100', debit: 100 }, { account: '1000', credit: 100 }] }, USER);
    await svc.postManual({ date: '2026-03-10', memo: 'Mar', lines: [{ account: '5100', debit: 200 }, { account: '1000', credit: 200 }] }, USER);
    assert.equal((await svc.profitAndLoss({ from: '2026-03-01', to: '2026-03-31' })).expenses.total, 200);
    assert.equal((await svc.profitAndLoss({ to: '2026-02-28' })).expenses.total, 100);
    assert.equal((await svc.trialBalance({ asOf: '2026-01-31' })).totalDebit, 100);
  });

  it('account ledger gives opening, running balance and closing', async () => {
    await svc.postManual({ date: '2026-01-05', memo: 'a', lines: [{ account: '1000', debit: 1000 }, { account: '3000', credit: 1000 }] }, USER);
    await svc.postManual({ date: '2026-02-05', memo: 'b', lines: [{ account: '1000', debit: 500 }, { account: '3000', credit: 500 }] }, USER);
    await svc.postManual({ date: '2026-02-20', memo: 'c', lines: [{ account: '5100', debit: 200 }, { account: '1000', credit: 200 }] }, USER);
    const ledger = await svc.accountLedger('1000', { from: '2026-02-01', to: '2026-02-28' });
    assert.equal(ledger.opening, 1000);
    assert.deepEqual(ledger.rows.map((r) => r.balance), [1500, 1300]);
    assert.equal(ledger.closing, 1300);
    assert.equal(ledger.totalDebit, 500);
    assert.equal(ledger.totalCredit, 200);
    await assert.rejects(svc.accountLedger('0000', {}), /not found/);
  });
});

describe('health check', () => {
  it('is all clear on healthy books', async () => {
    payment(1, 1000);
    const v = vendor();
    const bill = await svc.createBill({ vendorId: String(v._id), lines: [{ description: 'x', quantity: 1, unitCost: 100 }] }, USER);
    await svc.payBill(String(bill._id), { amount: 40 }, USER);
    const h = await svc.health();
    assert.equal(h.ok, true, JSON.stringify(h.checks.filter((c) => !c.ok)));
  });

  it('reports and repairs sales that never reached the ledger', async () => {
    payment(1, 1000);
    const first = await svc.runSync();
    assert.equal(first.sales, 1);
    fakes.journal.store.length = 0; // simulate lost entries
    const h = await svc.health(); // re-posts on the way
    assert.match(h.checks.find((c) => c.key === 'sync').detail, /Just posted 1 missing sale/);
    assert.equal(await balanceOf('4000'), 1000);
  });

  it('catches a damaged entry and a payables mismatch', async () => {
    const v = vendor();
    await svc.createBill({ vendorId: String(v._id), lines: [{ description: 'x', quantity: 1, unitCost: 100 }] }, USER);
    await svc.postManual({ memo: 'manual hit on AP', lines: [{ account: '2000', credit: 50 }, { account: '5100', debit: 50 }] }, USER);
    fakes.journal.store[0].lines[0].debit = 999; // corrupt one line directly
    const h = await svc.health();
    assert.equal(h.ok, false);
    const failing = h.checks.filter((c) => !c.ok).map((c) => c.key);
    assert.ok(failing.includes('tb'));
    assert.ok(failing.includes('entries'));
    assert.ok(failing.includes('ap_tally'));
  });

  it('flags a refund that exceeds the money received', async () => {
    fakes.journal.store.length = 0;
    await svc.postManual({ memo: 'bad', lines: [{ account: '4100', debit: 500 }, { account: '1100', credit: 500 }] }, USER);
    assert.equal((await svc.health()).checks.find((c) => c.key === 'gateway').ok, false);
  });
});

describe('finance documents', () => {
  const file = (name, mimetype, size = 10) => ({ originalname: name, mimetype, buffer: Buffer.alloc(size, 1) });

  it('stores uploads in the one folder and lists them without exposing storage paths', async () => {
    const doc = await svc.uploadDocument(file('invoice 1.pdf', 'application/pdf'), { kind: 'vendor_invoice', title: 'Farm invoice', linkedType: 'bill', linkedId: 'b1' }, USER);
    assert.equal(doc.kind, 'vendor_invoice');
    assert.equal(doc.storageKey, undefined);
    assert.equal((await readdir(docsDir)).length, 1);
    const listed = await svc.listDocuments({ linkedType: 'bill', linkedId: 'b1' });
    assert.equal(listed.length, 1);
    assert.equal(listed[0].storageKey, undefined);
    const { buffer } = await svc.openDocument(String(doc._id));
    assert.equal(buffer.length, 10);
  });

  it('only accepts PDFs and images, and needs a file', async () => {
    await assert.rejects(svc.uploadDocument(file('x.exe', 'application/x-msdownload'), {}, USER), /PDF, JPG, PNG or WEBP/);
    await assert.rejects(svc.uploadDocument(file('x.html', 'text/html'), {}, USER), /PDF, JPG, PNG or WEBP/);
    await assert.rejects(svc.uploadDocument(null, {}, USER), /Choose a file/);
  });

  it('sanitises hostile file names so nothing escapes the folder', async () => {
    const doc = await svc.uploadDocument(file('../../etc/passwd.png', 'image/png'), {}, USER);
    assert.ok(!doc.fileName.includes('/') && !doc.fileName.includes('..'));
    const names = await readdir(docsDir);
    assert.ok(names.every((n) => !n.includes('/') && !n.includes('\\')));
  });

  it('reports a missing file clearly and refuses odd ids', async () => {
    const doc = await svc.uploadDocument(file('a.pdf', 'application/pdf'), {}, USER);
    await rm(path.join(docsDir, (await readdir(docsDir))[0]));
    await assert.rejects(svc.openDocument(String(doc._id)), /missing from storage/);
    await assert.rejects(svc.openDocument('nope'), /Invalid document id/);
    await assert.rejects(svc.openDocument(oid(404)), /not found/);
  });
});

describe('who can do what', () => {
  const check = async (permission, perms, role = 'staff') => {
    const real = accessService.resolveForUser;
    accessService.resolveForUser = async () => ({ unrestricted: ['admin', 'superadmin'].includes(role), permissions: perms, group: null });
    try {
      let outcome;
      await requirePermission(permission)({ user: { userId: oid(9), role } }, {}, (e) => (outcome = e || 'ok'));
      return outcome === 'ok' ? 'ok' : outcome.statusCode;
    } finally {
      accessService.resolveForUser = real;
    }
  };

  it('viewing, buying and bookkeeping are separate permissions', async () => {
    assert.equal(await check('accounting.view', ['finance.view']), 403);
    assert.equal(await check('accounting.view', ['accounting.view']), 'ok');
    assert.equal(await check('accounting.purchases', ['accounting.view']), 403);
    assert.equal(await check('accounting.journal', ['accounting.view', 'accounting.purchases']), 403);
    assert.equal(await check('accounting.journal', ['accounting.journal']), 'ok');
    for (const p of ['accounting.view', 'accounting.purchases', 'accounting.journal']) {
      assert.equal(await check(p, [], 'superadmin'), 'ok');
      assert.equal(await check(p, [], 'admin'), 'ok');
    }
  });

  it('running reports is its own permission, separate from viewing the ledger', async () => {
    assert.equal(await check('accounting.reports', ['accounting.view', 'accounting.purchases', 'accounting.journal']), 403);
    assert.equal(await check('accounting.reports', ['accounting.reports']), 'ok');
    assert.equal(await check('accounting.reports', [], 'admin'), 'ok');
  });

  it('the permissions exist, and the Finance Admin group holds them', () => {
    const group = SYSTEM_GROUPS.find((g) => g.key === 'finance_admin');
    for (const p of ['accounting.view', 'accounting.reports', 'accounting.purchases', 'accounting.journal']) {
      assert.ok(ALL_PERMISSIONS.includes(p), p);
      assert.ok(group.permissions.includes(p), p);
    }
  });
});


// ── two books, report files and the letterhead ───────────────────────────────
describe('cash book and accrual book', () => {
  const scenario = async () => {
    payment(1, 1000); // a sale: money in
    const v = vendor();
    const bill = await svc.createBill({ vendorId: String(v._id), vendorInvoiceNo: 'V-9', lines: [{ description: 'Almonds', quantity: 10, unitCost: 700 }] }, USER);
    await svc.payBill(String(bill._id), { amount: 2000, method: 'bank' }, USER);
    await svc.postManual({ memo: 'Courier paid in cash', lines: [{ account: '5100', debit: 300 }, { account: '1000', credit: 300 }] }, USER);
    await svc.postManual({ memo: 'Electricity billed, not yet paid', lines: [{ account: '5100', debit: 500 }, { account: '2000', credit: 500 }] }, USER);
  };

  it('accrual counts bills and accruals when they happen; cash only when money moves', async () => {
    await scenario();
    const accrual = await svc.profitAndLoss({ basis: 'accrual' });
    const cash = await svc.profitAndLoss({ basis: 'cash' });
    assert.equal(accrual.income.total, 1000);
    assert.equal(accrual.expenses.total, 800); // 300 paid + 500 owed
    assert.equal(cash.income.total, 1000);
    assert.equal(cash.expenses.total, 300); // the 500 is not paid yet
    assert.equal(cash.netProfit, 700);
    assert.equal(accrual.basis, 'accrual');
    assert.equal(cash.basis, 'cash');
  });

  it('both books balance, and the cash book has no payables', async () => {
    await scenario();
    for (const basis of ['accrual', 'cash']) {
      assert.equal((await svc.trialBalance({ basis })).balanced, true, basis);
      assert.equal((await svc.balanceSheet({ basis })).balanced, true, basis);
    }
    const accrualBs = await svc.balanceSheet({ basis: 'accrual' });
    assert.equal(accrualBs.liabilities.total, 5000 + 500); // 7000 bill − 2000 paid + 500 accrued
    const cashBs = await svc.balanceSheet({ basis: 'cash' });
    assert.equal(cashBs.liabilities.total, 0);
    assert.equal(cashBs.assets.items.find((i) => i.code === '1200').amount, 2000); // stock counted as it is paid for
  });

  it('the ledger and account list follow the chosen book', async () => {
    await scenario();
    assert.equal((await svc.listAccounts({ basis: 'accrual' })).find((a) => a.code === '1200').balance, 7000);
    assert.equal((await svc.listAccounts({ basis: 'cash' })).find((a) => a.code === '1200').balance, 2000);
    const ledger = await svc.accountLedger('1010', { basis: 'cash' });
    assert.equal(ledger.closing, -1000); // 1,000 sale in, 2,000 bill payment out
    assert.equal(ledger.basis, 'cash');
  });

  it('defaults to accrual and refuses an unknown book', async () => {
    assert.equal((await svc.trialBalance({})).basis, 'accrual');
    await assert.rejects(svc.trialBalance({ basis: 'fantasy' }), /cash.*accrual/);
  });
});

describe('report files and the company letterhead', () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

  it('downloads the statements as a PDF and as CSV', async () => {
    payment(1, 1000);
    const pdf = await svc.exportReport({ report: 'pack', format: 'pdf', basis: 'cash', from: '2020-01-01', to: '2099-12-31' });
    assert.equal(pdf.mimeType, 'application/pdf');
    assert.equal(pdf.buffer.subarray(0, 5).toString(), '%PDF-');
    assert.match(pdf.fileName, /^financial-statements-cash-\d{4}-\d{2}-\d{2}\.pdf$/);
    const csv = await svc.exportReport({ report: 'pack', format: 'csv', basis: 'accrual', from: '2020-01-01', to: '2099-12-31' });
    const text = csv.buffer.toString('utf8');
    assert.match(text, /Trial balance/);
    assert.match(text, /Balance sheet/);
    assert.match(text, /Profit & loss/);
    assert.match(text, /Accrual basis/);
    assert.match(text, /Sales Revenue/);
  });

  it('exports each single report, and refuses unknown ones', async () => {
    for (const report of ['trial', 'balance', 'pl', 'aging']) {
      const file = await svc.exportReport({ report, format: 'csv' });
      assert.ok(file.buffer.length > 0, report);
    }
    await assert.rejects(svc.exportReport({ report: 'secrets' }), /Unknown report/);
    await assert.rejects(svc.exportReport({ report: 'trial', format: 'exe' }), /pdf or csv/);
  });

  it('keeps CSV cells from running as spreadsheet formulas', async () => {
    await svc.saveSettings({ companyName: '=HYPERLINK("http://evil","x")' });
    const text = (await svc.exportReport({ report: 'trial', format: 'csv' })).buffer.toString('utf8');
    assert.ok(!/(^|,)=HYPERLINK/m.test(text.replace('﻿', '')));
    assert.match(text, /'=HYPERLINK/);
  });

  it('stores a logo in the finance folder and uses it on PDFs', async () => {
    const plain = await svc.exportReport({ report: 'trial', format: 'pdf' });
    const settings = await svc.uploadLogo({ buffer: PNG, originalname: 'x.png' }, USER);
    assert.ok(settings.logoDocId);
    assert.equal((await readdir(docsDir)).length, 1);
    const withLogo = await svc.exportReport({ report: 'trial', format: 'pdf' });
    assert.ok(withLogo.buffer.length > plain.buffer.length, 'the logo is embedded');
    const found = await svc.getLogo();
    assert.equal(found.mimeType, 'image/png');
    // purchase orders and vouchers carry it too
    const po = await svc.createPurchaseOrder({ vendorId: String(vendor()._id), items: [{ description: 'Almonds', quantity: 1, unitCost: 10 }] }, USER);
    await svc.approvePurchaseOrder(String(po._id), USER);
    assert.equal((await readdir(docsDir)).length, 2); // logo + PO
    await svc.removeLogo();
    assert.equal((await svc.getSettings()).logoDocId, null);
  });

  it('only accepts real PNG or JPG images under 1 MB', async () => {
    await assert.rejects(svc.uploadLogo({ buffer: Buffer.from('<svg onload=alert(1)>') }, USER), /PNG or JPG/);
    await assert.rejects(svc.uploadLogo({ buffer: Buffer.from('%PDF-1.4 fake') }, USER), /PNG or JPG/);
    await assert.rejects(svc.uploadLogo({ buffer: Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]) }, USER), /under 1 MB/);
    await assert.rejects(svc.uploadLogo({}, USER), /Choose an image/);
    assert.equal((await readdir(docsDir).catch(() => [])).length, 0);
  });

  it('a damaged logo never stops a report from printing', async () => {
    await svc.uploadLogo({ buffer: Buffer.concat([PNG.subarray(0, 8), Buffer.from('garbage')]) }, USER);
    const file = await svc.exportReport({ report: 'pack', format: 'pdf' });
    assert.equal(file.buffer.subarray(0, 5).toString(), '%PDF-');
  });

  it('saves the company name and details, with sensible defaults', async () => {
    assert.equal((await svc.getSettings()).companyName, 'NutriGold');
    const saved = await svc.saveSettings({ companyName: '  Gold Nuts Pvt Ltd ', address: 'Mumbai', gstin: '27AAAAA0000A1Z5' });
    assert.equal(saved.companyName, 'Gold Nuts Pvt Ltd');
    assert.equal((await svc.saveSettings({ companyName: '' })).companyName, 'NutriGold');
  });
});
