// A payable in detail, and voiding a payment or bill entered by mistake.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';
import { installFake } from './helpers/fakeModel.js';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.NODE_ENV = 'test';
const docsDir = await mkdtemp(path.join(os.tmpdir(), 'finance-payables-'));
process.env.FINANCE_DOCS_DIR = docsDir;

const models = await import('../src/modules/accounting/accounting.models.js');
const { default: Payment } = await import('../src/modules/payments/payments.model.js');
const { default: svc, resetAccountingCache, syncSalesAndRefunds } = await import('../src/modules/accounting/accounting.service.js');
const { default: recon } = await import('../src/modules/accounting/reconcile.service.js');
const { default: toolbox } = await import('../src/modules/accounting/toolbox.service.js');

const fakes = {};
const USER = '0'.repeat(22) + '77';
const WHO = { id: USER, name: 'Asha Accounts' };
const day = (d) => new Date(d).toISOString().slice(0, 10);

before(() => {
  const unique = { account: ['code'], journal: ['entryNo', 'sourceKey'], po: ['poNumber'], bill: ['billNumber', 'recurringKey'], recon: ['number', 'openSlot'] };
  const all = { account: models.Account, journal: models.JournalEntry, vendor: models.Vendor, po: models.PurchaseOrder, bill: models.Bill, doc: models.FinanceDocument, settings: models.FinanceSettings, counter: models.Counter, recon: models.BankReconciliation, audit: models.FinanceAudit, slip: models.Payslip, payment: Payment, invoice: models.Invoice };
  for (const [key, model] of Object.entries(all)) fakes[key] = installFake(model, { unique: unique[key] || [] });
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

const bal = async (code, basis) => (await svc.listAccounts({ basis })).find((a) => a.code === code).balance;
async function newBill(total = 300) {
  const vendor = fakes.vendor.seed({ name: 'Nut Farm' });
  const bill = await svc.createBill({ vendorId: String(vendor._id), billDate: '2026-04-01', dueDate: '2026-04-30', lines: [{ description: 'Rent', quantity: 1, unitCost: total, account: '5100' }] }, USER);
  return String(bill._id);
}
const pay = (id, extra = {}) => svc.payBill(id, { amount: 300, method: 'cheque', reference: '000123', date: '2026-04-15', ...extra }, USER);

describe('payable detail', () => {
  it('shows who was paid, how, the cheque date and the post month', async () => {
    const id = await newBill();
    await pay(id, { payee: 'Ravi Traders', postMonth: '2026-05' });
    const bill = await svc.getBill(id);
    const [p] = bill.payments;
    assert.deepEqual([p.payee, p.methodLabel, p.reference, day(p.date), p.postMonth, p.reconciledIn], ['Ravi Traders', 'Cheque', '000123', '2026-04-15', '2026-05', '']);
    assert.deepEqual([bill.vendor.name, bill.postMonth, bill.lines[0].accountName !== ''], ['Nut Farm', '2026-04', true]);
    // booked in the post month, not on the cheque date
    assert.equal(day(fakes.journal.store.find((e) => e.sourceType === 'bill_payment').date), '2026-05-01');
  });

  it('a cheque needs its number, and the payee defaults to the vendor', async () => {
    const id = await newBill();
    await assert.rejects(pay(id, { reference: '' }), /cheque number/);
    await pay(id);
    assert.equal((await svc.getBill(id)).payments[0].payee, 'Nut Farm');
  });
});

describe('voiding', () => {
  it('voiding a payment reverses it in both books, reopens the bill and is recorded', async () => {
    const id = await newBill();
    await pay(id);
    const paymentId = (await svc.getBill(id)).payments[0]._id;
    await assert.rejects(svc.voidPayment(id, paymentId, {}, WHO), /reason/);
    await assert.rejects(svc.voidPayment(id, paymentId, { reason: 'early', date: '2026-04-01' }, WHO), /before the payment/);
    await svc.voidPayment(id, paymentId, { reason: 'Wrong vendor', date: '2026-04-16' }, WHO);
    const bill = await svc.getBill(id);
    assert.deepEqual([bill.status, bill.paid, bill.balance, bill.payments[0].voidReason, bill.payments[0].voidedByName], ['open', 0, 300, 'Wrong vendor', 'Asha Accounts']);
    assert.deepEqual([await bal('1010'), await bal('2000'), await bal('1010', 'cash'), await bal('5100', 'cash')], [0, 300, 0, 0]);
    assert.equal((await toolbox.history())[0].action, 'voided');
    await assert.rejects(svc.voidPayment(id, paymentId, { reason: 'again' }, WHO), /already voided/);
    await pay(id); // it can be paid again; the bill itself cannot be voided while something is paid
    await assert.rejects(svc.voidBill(id, USER, { reason: 'mistake' }, WHO), /Void its payments first/);
  });

  it('a voided payment and its reversal cannot be deleted from the toolbox', async () => {
    const id = await newBill();
    await pay(id);
    await svc.voidPayment(id, (await svc.getBill(id)).payments[0]._id, { reason: 'mistake' }, WHO);
    for (const type of ['bill_payment', 'reversal']) {
      const entry = fakes.journal.store.find((e) => e.sourceType === type);
      await assert.rejects(toolbox.deleteTransaction(entry._id, { reason: 'tidy up' }, WHO), /voided/);
    }
  });

  it('a reconciled payment can be neither voided nor deleted until unposted', async () => {
    await svc.postManual({ date: new Date('2026-04-01'), memo: 'Capital', lines: [{ account: '1010', debit: 1000 }, { account: '3000', credit: 1000 }] }, USER);
    const id = await newBill();
    await pay(id);
    const rec = await recon.start({ account: '1010', closingDate: '2026-04-30', statementBalance: 700 }, USER);
    await recon.save(rec._id, { cleared: rec.items.map((i) => i.key) });
    await recon.post(rec._id, USER);
    const [p] = (await svc.getBill(id)).payments;
    assert.equal(p.reconciledIn, rec.number);
    await assert.rejects(svc.voidPayment(id, p._id, { reason: 'mistake' }, WHO), /cannot be voided/);
    await assert.rejects(toolbox.deleteTransaction(p.entryId, { reason: 'mistake' }, WHO), /Unpost/);
    await toolbox.unpost(rec._id, { reason: 'fixing' }, WHO);
    await svc.voidPayment(id, p._id, { reason: 'mistake' }, WHO);
  });

  it('voiding an unpaid bill takes it out of what is owed', async () => {
    const id = await newBill();
    await svc.voidBill(id, USER, { reason: 'Entered twice' }, WHO);
    assert.equal(await bal('2000'), 0);
    const [h] = await toolbox.history();
    assert.deepEqual([h.action, h.reason], ['voided', 'Entered twice']);
  });
});
