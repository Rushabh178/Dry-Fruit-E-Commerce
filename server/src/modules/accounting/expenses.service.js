// Running costs: rent, electricity, hosting, internet, repairs… Each one is a vendor bill that goes to an expense
// account, so it appears in Payables, the ledger and every report with no special cases. This module adds the two
// things that make it quick: record-and-pay in one step, and bills that repeat every month.
import mongoose from 'mongoose';
import accountingService from './accounting.service.js';
import { Account, Bill, RecurringExpense, Vendor } from './accounting.models.js';
import { round2 } from './ledger.math.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const text = (v, max) => String(v ?? '').trim().slice(0, max);

async function expenseAccount(code) {
  const account = await Account.findOne({ code: String(code || '') }).lean();
  if (!account || account.type !== 'expense' || account.isActive === false) throw httpError('Choose an expense account (rent, utilities, hosting…).');
  return account;
}

/** One cost, recorded in one step: a bill to the vendor, optionally paid straight away. */
export async function recordExpense(payload = {}, userId) {
  const amount = round2(payload.amount);
  if (!(amount > 0)) throw httpError('Enter the amount.');
  const account = await expenseAccount(payload.account);
  const description = text(payload.description, 200) || account.name;
  const date = payload.date ? new Date(payload.date) : new Date();
  if (Number.isNaN(date.getTime())) throw httpError('That date is not valid.');
  const paidNow = Boolean(payload.paidNow);
  const bill = await accountingService.createBill(
    {
      vendorId: payload.vendorId,
      billDate: date,
      dueDate: paidNow ? date : payload.dueDate || new Date(date.getTime() + 7 * 86400000),
      vendorInvoiceNo: payload.vendorInvoiceNo,
      notes: payload.notes,
      lines: [{ description, quantity: 1, unitCost: amount, account: account.code }]
    },
    userId
  );
  if (!paidNow) return { bill, payment: null };
  const payment = await accountingService.payBill(bill._id, { amount, method: payload.method, date, reference: payload.reference }, userId);
  return { bill: payment.bill, payment };
}

// ── repeating bills ──────────────────────────────────────────────────────────
export async function listRecurring() {
  const rows = await RecurringExpense.find({}).sort({ title: 1 }).populate('vendorId', 'name').lean();
  const month = new Date().toISOString().slice(0, 7);
  const billed = new Set((await Bill.find({ recurringKey: { $ne: null } }).lean()).map((b) => b.recurringKey));
  return rows.map((r) => ({
    ...r,
    vendorName: r.vendorId?.name || '',
    vendorId: String(r.vendorId?._id || r.vendorId),
    billedThisMonth: billed.has(`recurring:${r._id}:${month}`)
  }));
}

export async function saveRecurring(id, payload = {}) {
  const title = text(payload.title, 80);
  if (!title) throw httpError('Give it a name, like “Warehouse rent”.');
  const vendor = validId(payload.vendorId) ? await Vendor.findById(payload.vendorId).lean() : null;
  if (!vendor) throw httpError('Choose who is paid (add them under Payables → vendors first).');
  const account = await expenseAccount(payload.account);
  const amount = round2(payload.amount);
  if (!(amount > 0)) throw httpError('Enter the monthly amount.');
  const day = Math.round(Number(payload.dayOfMonth || 1));
  if (!(day >= 1 && day <= 28)) throw httpError('The due day must be between 1 and 28.');
  const startMonth = payload.startMonth ? String(payload.startMonth) : '';
  if (startMonth && !MONTH.test(startMonth)) throw httpError('The start month is not valid.');
  const set = {
    title,
    vendorId: vendor._id,
    account: account.code,
    amount,
    dayOfMonth: day,
    startMonth,
    notes: text(payload.notes, 200),
    ...(payload.isActive !== undefined ? { isActive: Boolean(payload.isActive) } : {})
  };
  if (!id) return (await RecurringExpense.create(set)).toObject();
  if (!validId(id)) throw httpError('Invalid id.');
  const updated = await RecurringExpense.findByIdAndUpdate(id, { $set: set }, { new: true }).lean();
  if (!updated) throw httpError('Recurring expense not found.', 404);
  return updated;
}

/** Creates the month's bills for every active repeating expense. A month is billed once; running it again changes nothing. */
export async function generateRecurring({ month } = {}, userId) {
  if (!MONTH.test(String(month || ''))) throw httpError('Choose a month.');
  if (month > new Date().toISOString().slice(0, 7)) throw httpError('That month has not started yet.');
  const [y, m] = month.split('-').map(Number);
  const result = { month, created: [], skipped: 0, failed: [] };
  for (const r of await RecurringExpense.find({ isActive: true }).lean()) {
    if (r.startMonth && r.startMonth > month) continue;
    const key = `recurring:${r._id}:${month}`;
    if (await Bill.findOne({ recurringKey: key }).lean()) {
      result.skipped += 1;
      continue;
    }
    try {
      const bill = await accountingService.createBill(
        {
          vendorId: String(r.vendorId),
          billDate: new Date(Date.UTC(y, m - 1, 1)),
          dueDate: new Date(Date.UTC(y, m - 1, r.dayOfMonth)),
          notes: `${r.title} — ${month}`,
          lines: [{ description: `${r.title} (${month})`, quantity: 1, unitCost: r.amount, account: r.account }]
        },
        userId,
        { recurringKey: key }
      );
      result.created.push(bill);
    } catch (error) {
      if (error?.code === 11000) result.skipped += 1;
      else result.failed.push({ title: r.title, error: error?.message || 'Could not create the bill.' });
    }
  }
  return result;
}

const expensesService = { recordExpense, listRecurring, saveRecurring, generateRecurring };
export default expensesService;
