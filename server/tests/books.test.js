// Choosing which books (accrual, cash or both) a journal entry belongs to.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-books-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds } = await import('../src/modules/accounting/accounting.service.js');
const { typeFrom, trialBalance, toCashBasis } = await import('../src/modules/accounting/ledger.math.js');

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

describe('journal entries for accrual, cash or both books', () => {
  it('"accrual only" never reaches the cash book, even when it moves money', async () => {
    await svc.postManual({ memo: 'accrual only', books: 'accrual', lines: [{ account: '5100', debit: 80 }, { account: '1000', credit: 80 }] }, USER);
    assert.equal(await bal('5100', 'accrual'), 80);
    assert.equal(await bal('5100', 'cash'), 0);
  });

  it('"cash only" reaches the cash book but not the accrual book, even without moving money', async () => {
    await post('cash');
    assert.equal(await bal('5100', 'cash'), 100);
    assert.equal(await bal('5100', 'accrual'), 0);
  });

  it('"both" is in full in each book, even without moving money', async () => {
    await post('both');
    assert.equal(await bal('5100', 'accrual'), 100);
    assert.equal(await bal('5100', 'cash'), 100);
  });

  it('automatic (the default) keeps today\'s rule: accrual always, cash only when money moves', async () => {
    const e = await svc.postManual({ memo: 'no books given', lines: [{ account: '5100', debit: 100 }, { account: '2000', credit: 100 }] }, USER);
    assert.equal(e.books, 'auto');
    assert.equal(await bal('5100', 'accrual'), 100);
    assert.equal(await bal('5100', 'cash'), 0);
  });

  it('rejects an unknown books value', async () => {
    await assert.rejects(post('everywhere'), /which books/);
  });

  it('a reversal goes to the same books as the original', async () => {
    const e = await post('cash');
    await svc.reverse(e._id, { reason: 'oops' }, USER);
    assert.equal(await bal('5100', 'cash'), 0);
    assert.equal(await bal('5100', 'accrual'), 0);
    const rows = (await svc.listJournal()).rows;
    assert.ok(rows.filter((r) => r.sourceType === 'reversal').every((r) => r.books === 'cash'));
  });

  it('reports from the other book are unaffected: trial balance of each book still balances', async () => {
    await post('cash');
    await post('accrual');
    await post('both');
    for (const basis of ['accrual', 'cash']) assert.equal((await svc.trialBalance({ basis })).balanced, true);
  });

  it('the journal can be filtered to one book', async () => {
    await post('cash');
    await post('accrual');
    await post('auto');
    const memos = async (books) => (await svc.listJournal({ books })).rows.map((r) => r.memo).sort();
    assert.deepEqual(await memos('cash'), ['entry cash']);
    assert.deepEqual(await memos('accrual'), ['entry accrual', 'entry auto']);
    assert.equal((await svc.listJournal({})).total, 3);
  });

  it('toCashBasis honours the choice on a bare entry list', () => {
    const lines = [{ account: '5100', debit: 5, credit: 0 }, { account: '2000', debit: 0, credit: 5 }];
    const out = toCashBasis([{ books: 'accrual', lines }, { books: 'cash', lines }, { books: 'both', lines }, { books: 'auto', lines }]);
    assert.deepEqual(out.map((e) => e.books), ['cash', 'both']);
  });
});
