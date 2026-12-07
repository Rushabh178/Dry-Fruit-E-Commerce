// The accounting toolbox: change a date, delete a transaction, unpost a reconciliation, and the change history.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-toolbox-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds, postEntry } = await import('../src/modules/accounting/accounting.service.js');
const { default: recon } = await import('../src/modules/accounting/reconcile.service.js');
const { default: toolbox } = await import('../src/modules/accounting/toolbox.service.js');

const fakes = {};
const USER = '0'.repeat(22) + '77';
const WHO = { id: USER, name: 'Asha Accounts' };
const D = (s) => new Date(`${s}T10:00:00Z`);
const day = (d) => new Date(d).toISOString().slice(0, 10);

before(() => {
  fakes.account = installFake(models.Account, { unique: ['code'] });
  fakes.journal = installFake(models.JournalEntry, { unique: ['entryNo', 'sourceKey'] });
  fakes.vendor = installFake(models.Vendor);
  fakes.po = installFake(models.PurchaseOrder, { unique: ['poNumber'] });
  fakes.bill = installFake(models.Bill, { unique: ['billNumber', 'recurringKey'] });
  fakes.doc = installFake(models.FinanceDocument);
  fakes.settings = installFake(models.FinanceSettings);
  fakes.counter = installFake(models.Counter);
  fakes.recon = installFake(models.BankReconciliation, { unique: ['number', 'openSlot'] });
  fakes.audit = installFake(models.FinanceAudit);
  fakes.slip = installFake(models.Payslip);
  fakes.payment = installFake(Payment);
  fakes.invoice = installFake(models.Invoice);
});
after(async () => {
  Object.values(fakes).forEach((f) => f.restore());
  await rm(docsDir, { recursive: true, force: true });
});
beforeEach(async () => {
  Object.values(fakes).forEach((f) => f.reset());
  resetAccountingCache();
  await syncSalesAndRefunds({ force: true });
});

const bal = async (code) => (await svc.listAccounts()).find((a) => a.code === code).balance;
const find = async (q) => (await toolbox.listTransactions({ q })).rows[0];
const money = (memo = 'Capital', amount = 1000, date = '2026-04-05') =>
  svc.postManual({ date: D(date), memo, lines: [{ account: '1010', debit: amount }, { account: '3000', credit: amount }] }, USER);
async function postRec(closingDate, statementBalance, extra = {}) {
  let rec = await recon.start({ account: '1010', closingDate, statementBalance }, USER);
  rec = await recon.save(rec._id, { cleared: rec.items.map((i) => i.key), ...extra });
  return recon.post(rec._id, USER, WHO.name);
}

describe('toolbox: change date', () => {
  it('moves the transaction and records who did it and why', async () => {
    const e = await money();
    await toolbox.changeDate(e._id, { date: '2026-05-02', reason: 'Wrong month' }, WHO);
    assert.equal(day((await find('Capital')).date), '2026-05-02');
    const [h] = await toolbox.history();
    assert.deepEqual([h.action, h.userName, h.reason, day(h.before.date), day(h.after.date)], ['date_changed', 'Asha Accounts', 'Wrong month', '2026-04-05', '2026-05-02']);
  });

  it('needs a reason and a real new date', async () => {
    const e = await money();
    await assert.rejects(toolbox.changeDate(e._id, { date: '2026-05-02' }, WHO), /reason/);
    await assert.rejects(toolbox.changeDate(e._id, { date: '', reason: 'because' }, WHO), /new date/);
    await assert.rejects(toolbox.changeDate(e._id, { date: '2026-04-05', reason: 'because' }, WHO), /already the date/);
    assert.equal((await toolbox.history()).length, 0);
  });
});

describe('toolbox: delete', () => {
  it('takes the entry out of the books but keeps the record', async () => {
    const e = await money();
    await toolbox.deleteTransaction(e._id, { reason: 'Entered twice' }, WHO);
    assert.equal(await bal('1010'), 0);
    assert.equal((await svc.listJournal()).total, 0);
    assert.equal(fakes.journal.store.length, 1);
    const [h] = await toolbox.history();
    assert.deepEqual([h.action, h.userName, h.before.total], ['deleted', 'Asha Accounts', 1000]);
    await assert.rejects(toolbox.deleteTransaction(e._id, { reason: 'again' }, WHO), /already have been deleted/);
  });

  it('a deleted online payment is not posted again, and the health check agrees', async () => {
    const p = fakes.payment.seed({ razorpayOrderId: 'o1', razorpayPaymentId: 'pay_1', amount: 500, status: 'captured', createdAt: D('2026-04-10') });
    await postEntry({ date: D('2026-04-10'), memo: 'Online sale', sourceType: 'sale', sourceKey: `sale:${p._id}`, lines: [{ account: '1100', debit: 500 }, { account: '4000', credit: 500 }] });
    await syncSalesAndRefunds({ force: true }); // moves it to the bank
    const moved = await find('received in bank');
    assert.equal(moved.alsoEntries.length, 1);
    await toolbox.deleteTransaction(moved._id, { reason: 'Test payment' }, WHO);
    await syncSalesAndRefunds({ force: true });
    assert.deepEqual([await bal('1010'), await bal('1100'), await bal('4000')], [0, 0, 0]);
    const health = await svc.health();
    for (const key of ['missing', 'sales_tally', 'gateway']) assert.ok(health.checks.find((c) => c.key === key).ok, key);
  });

  it('deleting a bill payment re-opens the bill, and the bill itself must be voided instead', async () => {
    const vendor = fakes.vendor.seed({ name: 'Nut Farm' });
    const bill = await svc.createBill({ vendorId: String(vendor._id), billDate: '2026-04-01', dueDate: '2026-04-30', lines: [{ description: 'Almonds', quantity: 1, unitCost: 300, account: '1200' }] }, USER);
    const billId = String(bill.bill?._id || bill._id);
    await svc.payBill(billId, { amount: 300, date: '2026-04-15' }, USER);
    await assert.rejects(toolbox.deleteTransaction((await find('BILL-0001'))?._id && fakes.journal.store.find((e) => e.sourceType === 'bill')._id, { reason: 'nope' }, WHO), /Payables/);
    const payment = fakes.journal.store.find((e) => e.sourceType === 'bill_payment');
    await toolbox.deleteTransaction(payment._id, { reason: 'Cheque bounced' }, WHO);
    const after = await models.Bill.findById(billId).lean();
    assert.deepEqual([after.status, after.paid, after.payments.length], ['open', 0, 0]);
    await svc.payBill(billId, { amount: 300 }, USER); // can be paid again
  });

  it('a reversal must be deleted before the entry it reversed', async () => {
    const e = await money();
    const reversal = await svc.reverse(e._id, {}, USER);
    await assert.rejects(toolbox.deleteTransaction(e._id, { reason: 'wrong' }, WHO), /Delete the reversal/);
    await toolbox.deleteTransaction(reversal._id, { reason: 'wrong' }, WHO);
    await toolbox.deleteTransaction(e._id, { reason: 'wrong' }, WHO);
    assert.equal(await bal('1010'), 0);
  });
});

describe('toolbox: posted reconciliations', () => {
  it('locks cleared transactions until the reconciliation is unposted', async () => {
    const e = await money();
    const rec = await postRec('2026-04-30', 1000);
    await assert.rejects(toolbox.deleteTransaction(e._id, { reason: 'wrong' }, WHO), new RegExp(rec.number));
    await assert.rejects(toolbox.changeDate(e._id, { date: '2026-05-01', reason: 'wrong' }, WHO), /Unpost/);
    assert.equal((await find('Capital')).lockedBy, rec.number);
    await toolbox.unpost(rec._id, { reason: 'Correcting' }, WHO);
    await toolbox.changeDate(e._id, { date: '2026-04-06', reason: 'wrong' }, WHO);
  });

  it('a posted report follows later corrections to the books and stays in balance', async () => {
    await money();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 950 }, USER);
    const late = await money('Uncleared', 40, '2026-04-20');
    rec = await recon.getReconciliation(rec._id);
    await recon.save(rec._id, { cleared: [rec.items.find((i) => i.memo === 'Capital').key], bookItems: [{ memo: 'Bank fee', amount: -50, offsetAccount: '5380' }] });
    await recon.post(rec._id, USER);
    const read = async () => {
      const r = await recon.getReconciliation(rec._id);
      return [r.summary.glBalance, r.summary.otherItems, r.summary.difference, r.items.length, r.postedFigures?.glBalance ?? null];
    };
    assert.deepEqual(await read(), [1040, 40, 0, 2, null]);
    await toolbox.changeDate(late._id, { date: '2026-05-03', reason: 'Belongs to May' }, WHO);
    assert.deepEqual(await read(), [1000, 0, 0, 1, 1040]);
    await toolbox.changeDate(late._id, { date: '2026-04-21', reason: 'Back to April' }, WHO);
    assert.deepEqual(await read(), [1040, 40, 0, 2, null]);
    await toolbox.deleteTransaction(late._id, { reason: 'Entered by mistake' }, WHO);
    assert.deepEqual(await read(), [1000, 0, 0, 1, 1040]);
    await money('Back-dated', 7, '2026-04-25');
    assert.deepEqual(await read(), [1007, 7, 0, 2, 1040]);
    assert.ok((await recon.reportLayout(rec._id)).rows.some((r) => r.c.includes('Back-dated')));
  });

  it('a line cleared by a later reconciliation stays outstanding on the earlier report', async () => {
    await money();
    await money('Slow cheque', 25, '2026-04-28');
    let april = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 1000 }, USER);
    await recon.save(april._id, { cleared: [april.items.find((i) => i.memo === 'Capital').key] });
    await recon.post(april._id, USER);
    await postRec('2026-05-31', 1025);
    april = await recon.getReconciliation(april._id);
    assert.deepEqual([april.summary.otherItems, april.summary.difference, april.items.map((i) => [i.memo, i.cleared]), april.postedFigures], [25, 0, [['Capital', true], ['Slow cheque', false]], null]);
  });

  it('unposting reopens it, removes the fee it posted, and posting again works', async () => {
    await money();
    const rec = await postRec('2026-04-30', 950, { bookItems: [{ memo: 'Bank fee', amount: -50, offsetAccount: '5380' }] });
    assert.equal(await bal('1010'), 950);
    await toolbox.unpost(rec._id, { reason: 'Statement was wrong' }, WHO);
    const draft = await recon.getReconciliation(rec._id);
    assert.deepEqual([draft.status, draft.summary.balanced, draft.items.length], ['draft', true, 1]);
    assert.equal(await bal('1010'), 1000);
    await recon.post(rec._id, USER);
    assert.equal(await bal('1010'), 950);
    assert.equal(await bal('5380'), 50);
    const [h] = await toolbox.history();
    assert.deepEqual([h.action, h.ref, h.before.statementBalance], ['unposted', rec.number, 950]);
  });

  it('only the newest one can be unposted, with no other in progress', async () => {
    await money();
    const april = await postRec('2026-04-30', 1000);
    await money('More', 10, '2026-05-02');
    const may = await postRec('2026-05-31', 1010);
    assert.deepEqual((await recon.listReconciliations()).map((r) => r.canUnpost), [true, false]);
    await assert.rejects(toolbox.unpost(april._id, { reason: 'why not' }, WHO), new RegExp(`Unpost ${may.number} first`));
    await recon.start({ account: '1010', closingDate: '2026-06-30', statementBalance: 0 }, USER);
    await assert.rejects(toolbox.unpost(may._id, { reason: 'why not' }, WHO), /Discard it first/);
  });
});
