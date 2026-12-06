// Chart-of-accounts nature, opening/closing balances, payroll and running costs.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-payroll-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds } = await import('../src/modules/accounting/accounting.service.js');
const { default: payroll } = await import('../src/modules/accounting/payroll.service.js');
const { default: expenses } = await import('../src/modules/accounting/expenses.service.js');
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
  fakes.employee = installFake(models.Employee);
  fakes.payslip = installFake(models.Payslip, { unique: ['slot'] });
  fakes.recurring = installFake(models.RecurringExpense);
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

const balance = async (code, basis = 'accrual') => (await svc.listAccounts({ basis })).find((a) => a.code === code).balance;
const fund = (amount, date = new Date()) => svc.postManual({ date, memo: 'Capital', lines: [{ account: '1010', debit: amount }, { account: '3000', credit: amount }] }, USER);
const employee = (extra = {}) => payroll.saveEmployee(null, { name: 'Asha', designation: 'Packer', monthlySalary: 20000, monthlyDeduction: 2000, ...extra });
const vendor = () => svc.saveVendor(null, { name: 'Landlord' });

describe('account nature: normal balance and report', () => {
  it('works out the statement group from the three choices', () => {
    assert.equal(typeFrom({ normalBalance: 'debit', reportType: 'balance_sheet' }), 'asset');
    assert.equal(typeFrom({ normalBalance: 'credit', reportType: 'balance_sheet' }), 'liability');
    assert.equal(typeFrom({ normalBalance: 'credit', reportType: 'balance_sheet', group: 'equity' }), 'equity');
    assert.equal(typeFrom({ normalBalance: 'credit', reportType: 'income_statement' }), 'income');
    assert.equal(typeFrom({ normalBalance: 'debit', reportType: 'income_statement' }), 'expense');
    assert.throws(() => typeFrom({ normalBalance: 'sideways', reportType: 'balance_sheet' }), /debit or a credit/);
    assert.throws(() => typeFrom({ normalBalance: 'debit', reportType: 'nonsense' }), /balance sheet or the income statement/);
  });

  it('creates an account from normal balance + report, and lists every account with both', async () => {
    const loan = await svc.createAccount({ code: '2300', name: 'Bank Loan', normalBalance: 'credit', reportType: 'balance_sheet' });
    assert.equal(loan.type, 'liability');
    assert.equal(loan.normalBalance, 'credit');
    assert.equal(loan.reportType, 'balance_sheet');
    const welfare = await svc.createAccount({ code: '5900', name: 'Staff Welfare', normalBalance: 'debit', reportType: 'income_statement' });
    assert.equal(welfare.type, 'expense');
    const accounts = await svc.listAccounts();
    assert.ok(accounts.every((a) => a.normalBalance && a.reportType));
    assert.equal(accounts.find((a) => a.code === '4000').normalBalance, 'credit');
    assert.equal(accounts.find((a) => a.code === '4000').reportType, 'income_statement');
    assert.equal(accounts.find((a) => a.code === '1010').reportType, 'balance_sheet');
  });

  it('a new expense account can take bills, and a credit-natured one cannot', async () => {
    await svc.createAccount({ code: '5900', name: 'Staff Welfare', normalBalance: 'debit', reportType: 'income_statement' });
    await svc.createAccount({ code: '2300', name: 'Bank Loan', normalBalance: 'credit', reportType: 'balance_sheet' });
    const v = await vendor();
    const line = (account) => ({ vendorId: String(v._id), lines: [{ description: 'x', quantity: 1, unitCost: 100, account }] });
    assert.ok((await svc.createBill(line('5900'), USER)).total === 100);
    await assert.rejects(svc.createBill(line('2300'), USER), /asset or expense/);
  });

  it('lets an unused custom account change type, but never one with postings or a built-in one', async () => {
    const a = await svc.createAccount({ code: '5900', name: 'Misc', normalBalance: 'debit', reportType: 'income_statement' });
    const moved = await svc.updateAccount(String(a._id), { normalBalance: 'credit', reportType: 'balance_sheet', group: 'equity' });
    assert.equal(moved.type, 'equity');
    await fund(1000);
    await svc.postManual({ memo: 'use it', lines: [{ account: '1010', debit: 50 }, { account: '5900', credit: 50 }] }, USER);
    await assert.rejects(svc.updateAccount(String(a._id), { normalBalance: 'debit', reportType: 'income_statement' }), /already has postings/);
    assert.equal((await svc.updateAccount(String(a._id), { name: 'Renamed' })).name, 'Renamed');
    const cash = fakes.account.store.find((x) => x.code === '1000');
    await assert.rejects(svc.updateAccount(String(cash._id), { normalBalance: 'credit' }), /Built-in/);
  });
});

describe('opening (brought-forward) and closing balances', () => {
  const seed = async () => {
    await fund(10000, '2025-01-10'); // before the period
    await svc.postManual({ date: '2025-02-05', memo: 'Early rent', lines: [{ account: '5310', debit: 400 }, { account: '1010', credit: 400 }] }, USER);
    await svc.postManual({ date: '2025-03-12', memo: 'March rent', lines: [{ account: '5310', debit: 600 }, { account: '1010', credit: 600 }] }, USER);
  };

  it('the ledger brings forward what happened before the period and carries it forward', async () => {
    await seed();
    const l = await svc.accountLedger('5310', { from: '2025-03-01', to: '2025-03-31' });
    assert.equal(l.opening, 400);
    assert.equal(l.rows.length, 1);
    assert.equal(l.rows[0].balance, 1000);
    assert.equal(l.closing, 1000);
    assert.equal(l.account.normalBalance, 'debit');
  });

  it('the trial balance shows opening, period movement and closing, and stays balanced', async () => {
    await seed();
    const tb = await svc.trialBalance({ from: '2025-03-01', asOf: '2025-03-31' });
    assert.equal(tb.hasOpening, true);
    const rent = tb.rows.find((r) => r.code === '5310');
    assert.deepEqual([rent.openingDebit, rent.periodDebit, rent.debit], [400, 600, 1000]);
    const bank = tb.rows.find((r) => r.code === '1010');
    assert.deepEqual([bank.openingDebit, bank.periodCredit, bank.debit], [9600, 600, 9000]);
    assert.equal(tb.balanced, true);
    assert.equal(tb.totalOpeningDebit, tb.totalOpeningCredit);
    // without a start date nothing is "brought forward"
    const all = await svc.trialBalance({ asOf: '2025-03-31' });
    assert.equal(all.hasOpening, false);
    assert.equal(all.rows.find((r) => r.code === '5310').openingDebit, 0);
    assert.equal(all.rows.find((r) => r.code === '5310').debit, 1000);
  });

  it('the balance sheet carries an opening column and both positions balance', async () => {
    await seed();
    const bs = await svc.balanceSheet({ from: '2025-03-01', asOf: '2025-03-31' });
    assert.equal(bs.hasOpening, true);
    const bank = bs.assets.items.find((i) => i.code === '1010');
    assert.deepEqual([bank.opening, bank.amount], [9600, 9000]);
    assert.equal(bs.assets.openingTotal, 9600);
    assert.equal(bs.assets.total, 9000);
    assert.equal(bs.equity.openingTotal + bs.liabilities.openingTotal, bs.openingTotalLiabilitiesAndEquity);
    assert.equal(bs.assets.openingTotal, bs.openingTotalLiabilitiesAndEquity);
    assert.equal(bs.balanced, true);
  });

  it('the general-ledger report lists each active account with b/f and c/f, and skips idle ones', async () => {
    await seed();
    const gl = await svc.generalLedgerReport({ from: '2025-03-01', to: '2025-03-31' });
    const codes = gl.accounts.map((a) => a.code);
    assert.ok(codes.includes('5310') && codes.includes('1010') && codes.includes('3000'));
    assert.ok(!codes.includes('5340'));
    const rent = gl.accounts.find((a) => a.code === '5310');
    assert.deepEqual([rent.opening, rent.totalDebit, rent.closing], [400, 600, 1000]);
    // an account that only has history (nothing in the period) still shows its balance forward
    const capital = gl.accounts.find((a) => a.code === '3000');
    assert.equal(capital.rows.length, 0);
    assert.equal(capital.opening, 10000);
    assert.equal(capital.closing, 10000);
  });

  it('exports carry the opening and closing columns', async () => {
    await seed();
    const csv = (await svc.exportReport({ report: 'ledger', format: 'csv', from: '2025-03-01', to: '2025-03-31' })).buffer.toString('utf8');
    assert.match(csv, /Balance brought forward/);
    assert.match(csv, /balance carried forward/i);
    const trial = (await svc.exportReport({ report: 'trial', format: 'csv', from: '2025-03-01', to: '2025-03-31' })).buffer.toString('utf8');
    assert.match(trial, /Opening Dr,Opening Cr,Period Dr,Period Cr,Closing Dr,Closing Cr/);
    const bal = (await svc.exportReport({ report: 'balance', format: 'csv', from: '2025-03-01', to: '2025-03-31' })).buffer.toString('utf8');
    assert.match(bal, /Opening,Closing/);
    const pdf = await svc.exportReport({ report: 'ledger', format: 'pdf', from: '2025-03-01', to: '2025-03-31' });
    assert.equal(pdf.buffer.subarray(0, 4).toString(), '%PDF');
    assert.equal(pdf.fileName.endsWith('.pdf'), true);
  });

  it('works on the cash book too', async () => {
    await seed();
    const l = await svc.accountLedger('5310', { from: '2025-03-01', to: '2025-03-31', basis: 'cash' });
    assert.equal(l.opening, 400);
    assert.equal(l.closing, 1000);
    const tb = await svc.trialBalance({ from: '2025-03-01', asOf: '2025-03-31', basis: 'cash' });
    assert.equal(tb.balanced, true);
  });
});

describe('payroll', () => {
  it('validates employees', async () => {
    await assert.rejects(payroll.saveEmployee(null, { name: '', monthlySalary: 100 }), /name/);
    await assert.rejects(payroll.saveEmployee(null, { name: 'A', monthlySalary: 0 }), /salary/);
    await assert.rejects(payroll.saveEmployee(null, { name: 'A', monthlySalary: 100, monthlyDeduction: 100 }), /less than the salary/);
    const e = await employee();
    assert.equal((await payroll.listEmployees()).length, 1);
    assert.equal((await payroll.saveEmployee(String(e._id), { ...e, monthlySalary: 21000, monthlyDeduction: 2000 })).monthlySalary, 21000);
  });

  it('running payroll books gross to Salaries, net to Salaries Payable and deductions to Staff Deductions Payable', async () => {
    await employee();
    const run = await payroll.runPayroll({ month: thisMonth }, USER);
    assert.equal(run.created.length, 1);
    assert.equal(run.created[0].net, 18000);
    assert.equal(await balance('5300'), 20000);
    assert.equal(await balance('2100'), 18000);
    assert.equal(await balance('2110'), 2000);
    const tb = await svc.trialBalance({});
    assert.equal(tb.balanced, true);
    const entry = fakes.journal.store.find((e) => e.sourceType === 'payroll');
    assert.equal(entry.memo.includes('Asha'), false); // the journal does not name the employee
    assert.equal(fakes.doc.store.filter((d) => d.kind === 'payslip').length, 1);
  });

  it('running it twice does not pay anyone twice', async () => {
    await employee();
    await payroll.runPayroll({ month: thisMonth }, USER);
    const again = await payroll.runPayroll({ month: thisMonth }, USER);
    assert.equal(again.created.length, 0);
    assert.deepEqual(again.skipped, ['Asha']);
    assert.equal(await balance('5300'), 20000);
  });

  it('lets a month differ from standard pay and rejects bad figures', async () => {
    const e = await employee();
    const bad = await payroll.runPayroll({ month: thisMonth, items: [{ employeeId: String(e._id), gross: 100, deductions: 100 }] }, USER);
    assert.equal(bad.created.length, 0);
    assert.match(bad.failed[0].error, /less than the gross/);
    const ok = await payroll.runPayroll({ month: thisMonth, items: [{ employeeId: String(e._id), gross: 25000, deductions: 2500, note: 'Bonus' }] }, USER);
    assert.equal(ok.created[0].net, 22500);
    assert.equal(ok.created[0].note, 'Bonus');
    await assert.rejects(payroll.runPayroll({ month: '2999-01' }, USER), /not started/);
    await assert.rejects(payroll.runPayroll({ month: 'nope' }, USER), /Choose a month/);
  });

  it('paying clears Salaries Payable, can only happen once, and the books stay balanced', async () => {
    await fund(100000);
    await employee();
    const [slip] = (await payroll.runPayroll({ month: thisMonth }, USER)).created;
    const paid = await payroll.payPayslip(String(slip._id), { method: 'bank', reference: 'UTR1' }, USER);
    assert.equal(paid.status, 'paid');
    assert.equal(await balance('2100'), 0);
    assert.equal(await balance('1010'), 100000 - 18000);
    await assert.rejects(payroll.payPayslip(String(slip._id), { method: 'bank' }, USER), /already paid/);
    assert.equal(await balance('1010'), 82000);
    assert.equal((await svc.trialBalance({})).balanced, true);
    const { fileName, buffer } = await payroll.payslipFile(String(slip._id));
    assert.match(fileName, /-paid\.pdf$/);
    assert.equal(buffer.subarray(0, 4).toString(), '%PDF');
  });

  it('cash book counts salary only when it is paid; accrual counts it when it is earned', async () => {
    await fund(100000);
    await employee();
    const [slip] = (await payroll.runPayroll({ month: thisMonth }, USER)).created;
    const range = { from: `${thisMonth}-01`, to: '2999-12-31' };
    assert.equal((await svc.profitAndLoss({ ...range, basis: 'accrual' })).expenses.total, 20000);
    assert.equal((await svc.profitAndLoss({ ...range, basis: 'cash' })).expenses.total, 0);
    await payroll.payPayslip(String(slip._id), { method: 'bank' }, USER);
    const cash = await svc.profitAndLoss({ ...range, basis: 'cash' });
    assert.equal(cash.expenses.total, 18000);
    assert.equal(cash.expenses.items.find((i) => i.code === '5300').amount, 18000);
    // the held-back deductions become an expense on the cash book once they are paid over
    await payroll.remitDeductions({ amount: 2000, method: 'bank' }, USER);
    assert.equal((await svc.profitAndLoss({ ...range, basis: 'cash' })).expenses.total, 20000);
    assert.equal((await svc.balanceSheet({ basis: 'cash' })).balanced, true);
    assert.equal((await svc.trialBalance({ basis: 'cash' })).balanced, true);
  });

  it('cancels an unpaid payslip by reversing it, and the month can be run again', async () => {
    await employee();
    const [slip] = (await payroll.runPayroll({ month: thisMonth }, USER)).created;
    await payroll.voidPayslip(String(slip._id), USER);
    assert.equal(await balance('5300'), 0);
    assert.equal(await balance('2100'), 0);
    assert.equal((await payroll.listPayslips({ month: thisMonth })).rows.length, 0);
    const again = await payroll.runPayroll({ month: thisMonth }, USER);
    assert.equal(again.created.length, 1);
    assert.equal(await balance('5300'), 20000);
    await payroll.payPayslip(String(again.created[0]._id), { method: 'cash' }, USER);
    await assert.rejects(payroll.voidPayslip(String(again.created[0]._id), USER), /paid payslip cannot/);
  });

  it('pays deductions over only up to what is held', async () => {
    await fund(100000);
    await employee();
    await payroll.runPayroll({ month: thisMonth }, USER);
    await assert.rejects(payroll.remitDeductions({ amount: 5000 }, USER), /Only/);
    await assert.rejects(payroll.remitDeductions({ amount: 0 }, USER), /amount/);
    const r = await payroll.remitDeductions({ amount: 1500, method: 'bank' }, USER);
    assert.equal(r.remaining, 500);
    assert.equal((await payroll.payrollSummary()).deductionsHeld, 500);
  });

  it('payslips never appear among the shared finance documents', async () => {
    await employee();
    const [slip] = (await payroll.runPayroll({ month: thisMonth }, USER)).created;
    assert.equal((await svc.listDocuments({})).filter((d) => d.kind === 'payslip').length, 0);
    assert.equal((await svc.listDocuments({ kind: 'payslip' })).length, 0);
    const doc = fakes.doc.store.find((d) => d.kind === 'payslip');
    await assert.rejects(svc.openDocument(String(doc._id)), /not found/);
    assert.ok(slip.documentId || fakes.payslip.store[0].documentId);
  });
});

describe('running costs', () => {
  it('records an expense that is paid straight away', async () => {
    await fund(50000);
    const v = await vendor();
    const r = await expenses.recordExpense({ vendorId: String(v._id), account: '5310', amount: 12000, description: 'Warehouse rent', paidNow: true, method: 'bank' }, USER);
    assert.equal(r.bill.status, 'paid');
    assert.equal(await balance('5310'), 12000);
    assert.equal(await balance('1010'), 38000);
    assert.equal(await balance('2000'), 0);
  });

  it('records an unpaid expense as a bill that waits in Payables', async () => {
    const v = await vendor();
    const r = await expenses.recordExpense({ vendorId: String(v._id), account: '5320', amount: 3000, description: 'Electricity' }, USER);
    assert.equal(r.bill.status, 'open');
    assert.equal(await balance('2000'), 3000);
    assert.equal((await svc.listBills({ kind: 'expense' })).length, 1);
  });

  it('only accepts an expense account', async () => {
    const v = await vendor();
    await assert.rejects(expenses.recordExpense({ vendorId: String(v._id), account: '1200', amount: 10 }, USER), /expense account/);
    await assert.rejects(expenses.recordExpense({ vendorId: String(v._id), account: '5310', amount: 0 }, USER), /amount/);
  });

  it('keeps stock bills out of the running-costs list', async () => {
    const v = await vendor();
    await svc.createBill({ vendorId: String(v._id), lines: [{ description: 'Almonds', quantity: 10, unitCost: 100, account: '1200' }] }, USER);
    await expenses.recordExpense({ vendorId: String(v._id), account: '5360', amount: 500 }, USER);
    assert.equal((await svc.listBills({})).length, 2);
    assert.equal((await svc.listBills({ kind: 'expense' })).length, 1);
  });

  it('bills a monthly cost once per month, however many times it is run', async () => {
    const v = await vendor();
    await expenses.saveRecurring(null, { title: 'Warehouse rent', vendorId: String(v._id), account: '5310', amount: 15000, dayOfMonth: 5 });
    const first = await expenses.generateRecurring({ month: thisMonth }, USER);
    assert.equal(first.created.length, 1);
    assert.equal(first.created[0].total, 15000);
    const again = await expenses.generateRecurring({ month: thisMonth }, USER);
    assert.equal(again.created.length, 0);
    assert.equal(again.skipped, 1);
    assert.equal(await balance('5310'), 15000);
    assert.equal((await expenses.listRecurring())[0].billedThisMonth, true);
  });

  it('skips paused and not-yet-started costs, and refuses future months', async () => {
    const v = await vendor();
    const a = await expenses.saveRecurring(null, { title: 'Paused', vendorId: String(v._id), account: '5330', amount: 100 });
    await expenses.saveRecurring(String(a._id), { ...a, vendorId: String(v._id), isActive: false });
    await expenses.saveRecurring(null, { title: 'Later', vendorId: String(v._id), account: '5330', amount: 100, startMonth: '2999-01' });
    assert.equal((await expenses.generateRecurring({ month: thisMonth }, USER)).created.length, 0);
    await assert.rejects(expenses.generateRecurring({ month: '2999-01' }, USER), /not started/);
    await assert.rejects(expenses.saveRecurring(null, { title: 'x', vendorId: String(v._id), account: '4000', amount: 1 }), /expense account/);
    await assert.rejects(expenses.saveRecurring(null, { title: 'x', vendorId: String(v._id), account: '5310', amount: 1, dayOfMonth: 31 }), /between 1 and 28/);
  });
});

describe('cash-basis maths for wages', () => {
  it('re-points salary payables to Salaries & Wages on cash entries only', () => {
    const entries = [
      { sourceType: 'payroll', lines: [{ account: '5300', debit: 100, credit: 0 }, { account: '2100', debit: 0, credit: 100 }] },
      { sourceType: 'salary_payment', lines: [{ account: '2100', debit: 100, credit: 0 }, { account: '1010', debit: 0, credit: 100 }] }
    ];
    const book = toCashBasis(entries);
    assert.equal(book.length, 1);
    assert.deepEqual(book[0].lines.map((l) => l.account), ['5300', '1010']);
    assert.equal(trialBalance([{ code: '5300', name: 'x', type: 'expense' }, { code: '1010', name: 'y', type: 'asset' }], book.flatMap((e) => e.lines)).balanced, true);
  });
});
