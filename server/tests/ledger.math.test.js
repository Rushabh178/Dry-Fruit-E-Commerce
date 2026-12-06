// Double-entry maths: validation, trial balance, P&L, balance sheet, T-account ledger, payables ageing.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  accountLedger,
  balanceSheet,
  payablesAging,
  profitAndLoss,
  toPaise,
  trialBalance,
  validateLines
} from '../src/modules/accounting/ledger.math.js';

const accounts = [
  { code: '1000', name: 'Cash', type: 'asset' },
  { code: '1010', name: 'Bank', type: 'asset' },
  { code: '1100', name: 'Gateway', type: 'asset' },
  { code: '1200', name: 'Inventory', type: 'asset' },
  { code: '2000', name: 'Payables', type: 'liability' },
  { code: '3000', name: 'Capital', type: 'equity' },
  { code: '4000', name: 'Sales', type: 'income' },
  { code: '4100', name: 'Refunds', type: 'income' },
  { code: '5100', name: 'Opex', type: 'expense' }
];
const known = new Set(accounts.map((a) => a.code));
const L = (account, debit = 0, credit = 0) => ({ account, debit, credit });

// A small, realistic set of books.
const books = [
  L('1010', 100000, 0), L('3000', 0, 100000), // owner puts in 1,00,000
  L('1200', 40000, 0), L('2000', 0, 40000), // stock bought on credit
  L('2000', 15000, 0), L('1010', 0, 15000), // part-paid the vendor
  L('1100', 25000, 0), L('4000', 0, 25000), // online sales
  L('4100', 2000, 0), L('1100', 0, 2000), // a refund
  L('5100', 3000, 0), L('1000', 0, 3000) // petty expense
];

describe('validateLines', () => {
  it('accepts a balanced entry and rounds to paise', () => {
    const r = validateLines([{ account: '1000', debit: 10.1 }, { account: '4000', credit: 10.1 }], known);
    assert.equal(r.total, 10.1);
  });
  it('rejects unbalanced entries, with the difference', () => {
    assert.throws(() => validateLines([L('1000', 100), L('4000', 0, 99.5)], known), /Difference: 0\.5/);
  });
  it('is not fooled by floating point (0.1 + 0.2)', () => {
    validateLines([L('1000', 0.1), L('1010', 0.2), L('4000', 0, 0.3)], known);
  });
  it('needs two lines, a real account, and one side per line', () => {
    assert.throws(() => validateLines([L('1000', 5)], known), /at least two/);
    assert.throws(() => validateLines([L('9999', 5), L('4000', 0, 5)], known), /does not exist/);
    assert.throws(() => validateLines([L('1000', 5, 5), L('4000', 0, 0)], known), /either a debit or a credit/);
    assert.throws(() => validateLines([L('1000', 0, 0), L('4000', 0, 0)], known), /enter a debit or a credit/);
    assert.throws(() => validateLines([L('1000', -5), L('4000', 0, -5)], known), /negative/);
  });
});

describe('trial balance', () => {
  it('balances when every entry balances', () => {
    const tb = trialBalance(accounts, books);
    assert.equal(tb.balanced, true);
    assert.equal(tb.totalDebit, tb.totalCredit);
    const bank = tb.rows.find((r) => r.code === '1010');
    assert.deepEqual([bank.debit, bank.credit], [85000, 0]);
    const sales = tb.rows.find((r) => r.code === '4000');
    assert.deepEqual([sales.debit, sales.credit], [0, 25000]);
  });
  it('shows an accounts that has a credit balance in the credit column', () => {
    const tb = trialBalance(accounts, [...books, L('1000', 0, 5000), L('3000', 5000, 0)]);
    assert.equal(tb.rows.find((r) => r.code === '1000').credit, 8000); // cash overdrawn by 3,000 + 5,000
  });
  it('exposes a damaged ledger instead of hiding it', () => {
    const tb = trialBalance(accounts, [...books, L('1000', 777, 0)]); // one-sided line
    assert.equal(tb.balanced, false);
    assert.equal(tb.difference, 777);
  });
  it('keeps postings to unknown accounts visible', () => {
    const tb = trialBalance(accounts, [...books, L('9999', 50, 0), L('4000', 0, 50)]);
    assert.ok(tb.rows.some((r) => r.code === '9999' && r.type === 'unknown'));
    assert.equal(tb.balanced, true);
  });
});

describe('profit & loss', () => {
  it('net sales less expenses; refunds reduce income', () => {
    const pl = profitAndLoss(accounts, books);
    assert.equal(pl.income.total, 23000); // 25,000 sales − 2,000 refunds
    assert.equal(pl.expenses.total, 3000);
    assert.equal(pl.netProfit, 20000);
    assert.equal(pl.income.items.find((i) => i.code === '4100').amount, -2000);
  });
  it('inventory purchases are not an expense', () => {
    assert.equal(profitAndLoss(accounts, books).expenses.items.some((i) => i.code === '1200'), false);
  });
});

describe('balance sheet', () => {
  it('assets = liabilities + equity (including profit to date)', () => {
    const bs = balanceSheet(accounts, books);
    assert.equal(bs.balanced, true);
    assert.equal(bs.assets.total, 85000 + 40000 + 23000 + 0 - 3000); // bank + stock + gateway − cash spent
    assert.equal(bs.liabilities.total, 25000);
    assert.equal(bs.equity.total, 100000 + 20000);
    assert.equal(bs.totalLiabilitiesAndEquity, bs.assets.total);
  });
  it('flags it when the books do not balance', () => {
    const bs = balanceSheet(accounts, [...books, L('1000', 500, 0)]);
    assert.equal(bs.balanced, false);
    assert.equal(bs.difference, 500);
  });
});

describe('account ledger (T-account)', () => {
  const row = (debit, credit) => ({ date: '2026-01-01', entryNo: 1, memo: 'x', debit, credit });
  it('running balance follows the account nature', () => {
    const asset = accountLedger('asset', [row(1000, 0)], [row(500, 0), row(0, 200)]);
    assert.equal(asset.opening, 1000);
    assert.deepEqual(asset.rows.map((r) => r.balance), [1500, 1300]);
    assert.equal(asset.closing, 1300);
    const income = accountLedger('income', [], [row(0, 400), row(100, 0)]);
    assert.deepEqual(income.rows.map((r) => r.balance), [400, 300]);
    assert.equal(income.totalDebit, 100);
    assert.equal(income.totalCredit, 400);
  });
  it('opening balance carries everything before the range', () => {
    assert.equal(accountLedger('liability', [row(0, 300), row(100, 0)], []).closing, 200);
  });
});

describe('payables ageing', () => {
  const now = new Date('2026-06-30');
  const bill = (id, total, paid, due, status = 'open') => ({ id, total, paid, dueDate: new Date(due), status });
  it('buckets by days overdue and ignores paid and void bills', () => {
    const r = payablesAging(
      [
        bill('a', 100, 0, '2026-07-10'), // not due yet
        bill('b', 200, 50, '2026-06-20'), // 10 days
        bill('c', 300, 0, '2026-05-15'), // 46 days
        bill('d', 400, 0, '2026-04-20'), // 71 days
        bill('e', 500, 0, '2026-01-01'), // 90+
        bill('f', 999, 999, '2026-01-01', 'paid'),
        bill('g', 999, 0, '2026-01-01', 'void')
      ],
      now
    );
    assert.deepEqual(r.buckets, { current: 100, d1_30: 150, d31_60: 300, d61_90: 400, d90plus: 500 });
    assert.equal(r.total, 1450);
    assert.equal(r.rows.length, 5);
  });
  it('uses paise so cents do not drift', () => {
    assert.equal(toPaise(1.005 * 3), 301); // sanity: rounding is applied, not truncated
  });
});

describe('cash basis', () => {
  const entry = (sourceType, lines, extra = {}) => ({ sourceType, lines, ...extra });
  it('drops accrual-only entries and keeps everything that moved money', async () => {
    const { toCashBasis } = await import('../src/modules/accounting/ledger.math.js');
    const out = toCashBasis([
      entry('sale', [L('1100', 500), L('4000', 0, 500)]),
      entry('bill', [L('1200', 900), L('2000', 0, 900)]),
      entry('manual', [L('5100', 50), L('2000', 0, 50)]),
      entry('manual', [L('5100', 70), L('1000', 0, 70)])
    ]);
    assert.equal(out.length, 2);
    assert.deepEqual(out.map((e) => e.sourceType), ['sale', 'manual']);
  });
  it('spreads a bill payment over the bill’s cost accounts, to the paisa', async () => {
    const { toCashBasis } = await import('../src/modules/accounting/ledger.math.js');
    const bill = { lines: [{ account: '1200', quantity: 10, unitCost: 400 }, { account: '5100', quantity: 1, unitCost: 3000 }] };
    const pay = entry('bill_payment', [L('2000', 3500), L('1010', 0, 3500)], { sourceKey: 'billpay:abc' });
    const [out] = toCashBasis([pay], new Map([['abc', bill]]));
    assert.deepEqual(out.lines.map((l) => [l.account, l.debit, l.credit]), [['1200', 2000, 0], ['5100', 1500, 0], ['1010', 0, 3500]]);
    const odd = entry('bill_payment', [L('2000', 100), L('1010', 0, 100)], { sourceKey: 'billpay:odd' });
    const thirds = { lines: [1, 2, 3].map((n) => ({ account: `5${n}00`, quantity: 1, unitCost: 10 })) };
    const [split] = toCashBasis([odd], new Map([['odd', thirds]]));
    assert.equal(split.lines.reduce((s, l) => s + toPaise(l.debit), 0), 10000); // nothing lost to rounding
  });
});
