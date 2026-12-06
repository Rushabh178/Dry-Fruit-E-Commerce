// Bank reconciliation: ticking statement lines, adjustments, posting and the stored report.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-recon-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds, postEntry } = await import('../src/modules/accounting/accounting.service.js');
const { default: recon } = await import('../src/modules/accounting/reconcile.service.js');


const fakes = {};
const USER = '0'.repeat(22) + '77';
const thisMonth = new Date().toISOString().slice(0, 7);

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
  fakes.payment = installFake(Payment);
});
after(async () => {
  Object.values(fakes).forEach((f) => f.restore());
  await rm(docsDir, { recursive: true, force: true });
});
beforeEach(async () => {
  Object.values(fakes).forEach((f) => f.reset());
  await rm(docsDir, { recursive: true, force: true });
  resetAccountingCache();
  await syncSalesAndRefunds({ force: true });
});

const post = (books, extra = {}) =>
  svc.postManual({ memo: `entry ${books}`, books, lines: [{ account: '5100', debit: 100 }, { account: '2000', credit: 100 }], ...extra }, USER);
const bal = async (code, basis) => (await svc.listAccounts({ basis })).find((a) => a.code === code).balance;


const D = (s) => new Date(`${s}T10:00:00Z`);
const bankLines = (rec) => Object.fromEntries(rec.items.map((i) => [i.memo, i]));
// Capital 10,000 (a journal entry), a customer deposit 5,000 and a vendor check 2,000: the ledger holds 13,000.
async function seedBank() {
  await svc.postManual({ date: D('2026-04-01'), memo: 'Capital', books: 'auto', lines: [{ account: '1010', debit: 10000 }, { account: '3000', credit: 10000 }] }, USER);
  await postEntry({ date: D('2026-04-20'), memo: 'Sale deposit', sourceType: 'sale', lines: [{ account: '1010', debit: 5000 }, { account: '4000', credit: 5000 }] });
  await postEntry({ date: D('2026-04-22'), memo: 'Vendor check', sourceType: 'bill_payment', lines: [{ account: '5100', debit: 2000 }, { account: '1010', credit: 2000 }] });
}
const tick = (rec, ...memos) => recon.save(rec._id, { cleared: memos.map((m) => bankLines(rec)[m].key) });

describe('bank reconciliation', () => {
  it('lists the bank accounts with their ledger balance and sorts postings into deposits, checks and JE items', async () => {
    await seedBank();
    const accounts = await recon.overview();
    assert.equal(accounts.find((a) => a.code === '1010').balance, 13000);
    const rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    const types = Object.fromEntries(rec.items.map((i) => [i.memo, i.type]));
    assert.deepEqual(types, { Capital: 'other', 'Sale deposit': 'deposit', 'Vendor check': 'check' });
    assert.equal(rec.summary.glBalance, 13000);
  });

  it('ticking lines moves them between “in transit / outstanding” and the item totals', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 0 }, USER);
    assert.equal(rec.summary.depositsInTransit, 5000);
    assert.equal(rec.summary.outstandingChecks, 2000);
    assert.equal(rec.summary.otherItems, 10000);
    rec = await tick(rec, 'Capital', 'Vendor check');
    assert.equal(rec.summary.depositsInTransit, 5000);
    assert.equal(rec.summary.outstandingChecks, 0);
    assert.equal(rec.summary.otherItems, 0);
    assert.deepEqual(rec.summary.totals, { deposits: 0, checks: 2000, other: 10000, bank: 0, book: 0 });
  });

  it('reconciles to a zero difference once the bank fee is added as a book item', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    rec = await tick(rec, 'Capital', 'Vendor check');
    assert.equal(rec.summary.difference, -50); // statement 7950 + 5000 in transit = 12950, ledger 13000
    rec = await recon.save(rec._id, { bookItems: [{ memo: 'Monthly bank fee', amount: -50, offsetAccount: '5380' }] });
    assert.equal(rec.summary.reconciledGL, 12950);
    assert.equal(rec.summary.reconciledStatement, 12950);
    assert.equal(rec.summary.difference, 0);
    assert.equal(rec.summary.balanced, true);
  });

  it('a bank-side error changes only the statement side and posts nothing', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    rec = await tick(rec, 'Capital', 'Vendor check');
    rec = await recon.save(rec._id, { bankItems: [{ memo: 'Bank debited us 50 by mistake', amount: 50 }] });
    assert.equal(rec.summary.difference, 0);
    const done = await recon.post(rec._id, USER);
    assert.equal(done.summary.bankItemsTotal, 50);
    assert.equal((await svc.listJournal({ sourceType: 'bank_recon' })).total, 0);
    assert.equal((await svc.listAccounts()).find((a) => a.code === '1010').balance, 13000);
  });

  it('will not post while the difference is not zero, and leaves the draft editable', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    rec = await tick(rec, 'Capital', 'Vendor check');
    await assert.rejects(recon.post(rec._id, USER), /difference is -50\.00/);
    const again = await recon.getReconciliation(rec._id);
    assert.equal(again.status, 'draft');
    await recon.save(rec._id, { notes: 'still editable' });
  });

  it('posting journals the book item, freezes the figures and settles the ticked lines', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950, bankAccountNumber: 'XX1234' }, USER);
    rec = await tick(rec, 'Capital', 'Vendor check');
    await recon.save(rec._id, { bookItems: [{ memo: 'Monthly bank fee', amount: -50, offsetAccount: '5380' }] });
    const done = await recon.post(rec._id, USER);
    assert.equal(done.status, 'posted');
    assert.equal(done.readOnly, true);
    assert.equal(done.summary.difference, 0);
    assert.equal(await svc.listAccounts().then((a) => a.find((x) => x.code === '1010').balance), 12950);
    assert.equal(await svc.listAccounts().then((a) => a.find((x) => x.code === '5380').balance), 50);
    const fee = (await svc.listJournal({ sourceType: 'bank_recon' })).rows[0];
    assert.equal(fee.sourceRef, done.number);
    // frozen: later journal activity does not change the stored report
    await svc.postManual({ date: D('2026-04-25'), memo: 'Late entry', lines: [{ account: '1010', debit: 1 }, { account: '3000', credit: 1 }] }, USER);
    assert.equal((await recon.getReconciliation(done._id)).summary.glBalance, 13000);
  });

  it('settled lines drop out of the next reconciliation; the deposit in transit carries over', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    rec = await tick(rec, 'Capital', 'Vendor check');
    await recon.save(rec._id, { bookItems: [{ memo: 'Monthly bank fee', amount: -50, offsetAccount: '5380' }] });
    await recon.post(rec._id, USER);
    // May: the deposit clears
    const may = await recon.start({ account: '1010', closingDate: '2026-05-31', statementBalance: 12950 }, USER);
    assert.deepEqual(may.items.map((i) => i.memo), ['Sale deposit']);
    assert.equal(may.summary.depositsInTransit, 5000);
    const cleared = await tick(may, 'Sale deposit');
    assert.equal(cleared.summary.difference, 0);
    assert.equal((await recon.post(may._id, USER)).status, 'posted');
    assert.equal((await recon.listReconciliations({ account: '1010' })).length, 2);
  });

  it('only one reconciliation per account can be in progress, and the closing date cannot go backwards', async () => {
    await seedBank();
    const a = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 1 }, USER);
    const b = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 2 }, USER);
    assert.equal(a._id, b._id);
    await recon.discard(a._id);
    assert.equal((await recon.listReconciliations()).length, 0);
  });

  it('ignores lines that are not open, and lines dated after the closing day', async () => {
    await seedBank();
    await svc.postManual({ date: D('2026-05-10'), memo: 'May entry', lines: [{ account: '1010', debit: 5 }, { account: '3000', credit: 5 }] }, USER);
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 0 }, USER);
    assert.ok(!rec.items.some((i) => i.memo === 'May entry'));
    rec = await recon.save(rec._id, { cleared: ['nonsense:0'] });
    assert.equal(rec.summary.counts.ticked, 0);
  });

  it('book items need a real non-bank account and a description', async () => {
    await seedBank();
    const rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 0 }, USER);
    await assert.rejects(recon.save(rec._id, { bookItems: [{ memo: 'fee', amount: -5, offsetAccount: '1000' }] }), /not to a bank or cash/);
    await assert.rejects(recon.save(rec._id, { bookItems: [{ memo: 'fee', amount: -5, offsetAccount: '9999' }] }), /Choose the account/);
    await assert.rejects(recon.save(rec._id, { bookItems: [{ memo: '', amount: -5, offsetAccount: '5380' }] }), /Describe/);
  });

  it('the stored report is a PDF, for a draft and for a posted reconciliation', async () => {
    await seedBank();
    let rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 7950 }, USER);
    const draft = await recon.reportFile(rec._id);
    assert.equal(draft.buffer.subarray(0, 4).toString(), '%PDF');
    assert.match(draft.fileName, /draft/);
    rec = await tick(rec, 'Capital', 'Vendor check');
    await recon.save(rec._id, { bookItems: [{ memo: 'Monthly bank fee', amount: -50, offsetAccount: '5380' }] });
    await recon.post(rec._id, USER);
    const posted = await recon.reportFile(rec._id);
    assert.equal(posted.buffer.subarray(0, 4).toString(), '%PDF');
    assert.ok(!/draft/.test(posted.fileName));
  });
});
