// Staff and salaries. Every payslip posts to the same double-entry ledger as everything else:
//   run payroll   Dr Salaries & Wages (gross)   Cr Salaries Payable (net)   Cr Staff Deductions Payable (deductions)
//   pay salary    Dr Salaries Payable           Cr Bank / Cash
//   pay deductions to the authority   Dr Staff Deductions Payable   Cr Bank / Cash
// On the cash book the two payables are not liabilities: paying them counts as the salary expense (see toCashBasis).
import mongoose from 'mongoose';
import accountingService, { CODE, loadBrand, postEntry, reverseEntry } from './accounting.service.js';
import { Employee, FinanceDocument, Payslip } from './accounting.models.js';
import { buildPayslipPdf, readDocumentFile, saveDocument } from './documents.js';
import { fromPaise, round2, toPaise } from './ledger.math.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const nowMonth = () => new Date().toISOString().slice(0, 7);
const monthEnd = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0));
};
const monthName = (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const text = (v, max) => String(v ?? '').trim().slice(0, max);

function checkMonth(month) {
  if (!MONTH.test(String(month || ''))) throw httpError('Choose a month.');
  if (month > nowMonth()) throw httpError('Payroll cannot be run for a month that has not started.');
  return month;
}

function when(value) {
  if (!value) return new Date();
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw httpError('That date is not valid.');
  return d;
}

const balanceOf = async (code) => (await accountingService.listAccounts()).find((a) => a.code === code)?.balance || 0;

// ── employees ────────────────────────────────────────────────────────────────
export async function listEmployees() {
  return Employee.find({}).sort({ name: 1 }).lean();
}

export async function saveEmployee(id, payload = {}) {
  const name = text(payload.name, 80);
  if (!name) throw httpError('Enter the employee’s name.');
  const salary = round2(payload.monthlySalary);
  const deduction = round2(payload.monthlyDeduction || 0);
  if (!(salary > 0)) throw httpError('Enter the monthly salary (before deductions).');
  if (deduction < 0 || deduction >= salary) throw httpError('Monthly deductions must be less than the salary.');
  const joinedOn = payload.joinedOn ? new Date(payload.joinedOn) : null;
  if (joinedOn && Number.isNaN(joinedOn.getTime())) throw httpError('That joining date is not valid.');
  const set = {
    name,
    designation: text(payload.designation, 60),
    phone: text(payload.phone, 30),
    email: text(payload.email, 80),
    joinedOn,
    monthlySalary: salary,
    monthlyDeduction: deduction,
    payNote: text(payload.payNote, 120),
    ...(payload.isActive !== undefined ? { isActive: Boolean(payload.isActive) } : {})
  };
  if (!id) return (await Employee.create(set)).toObject();
  if (!validId(id)) throw httpError('Invalid employee id.');
  const updated = await Employee.findByIdAndUpdate(id, { $set: set }, { new: true }).lean();
  if (!updated) throw httpError('Employee not found.', 404);
  return updated;
}

// ── payslips ─────────────────────────────────────────────────────────────────
export async function listPayslips({ month, employeeId, status } = {}) {
  const query = {};
  if (month) query.month = String(month);
  if (validId(employeeId)) query.employeeId = employeeId;
  if (status && status !== 'all') query.status = status;
  else if (!status) query.status = { $ne: 'void' };
  const rows = await Payslip.find(query).sort({ month: -1, employeeName: 1 }).lean();
  const sum = (list, key) => fromPaise(list.reduce((s, r) => s + toPaise(r[key]), 0));
  const live = rows.filter((r) => r.status !== 'void');
  return {
    rows,
    totals: { gross: sum(live, 'gross'), deductions: sum(live, 'deductions'), net: sum(live, 'net'), paid: sum(live.filter((r) => r.status === 'paid'), 'net'), unpaid: sum(live.filter((r) => r.status === 'unpaid'), 'net') }
  };
}

export async function payrollSummary() {
  const [employees, owed, held] = await Promise.all([Employee.find({ isActive: true }).lean(), balanceOf(CODE.wagesPayable), balanceOf(CODE.deductionsPayable)]);
  return {
    activeEmployees: employees.length,
    monthlyGross: fromPaise(employees.reduce((s, e) => s + toPaise(e.monthlySalary), 0)),
    monthlyNet: fromPaise(employees.reduce((s, e) => s + toPaise(e.monthlySalary) - toPaise(e.monthlyDeduction), 0)),
    salariesOwed: owed, // approved payslips not yet paid
    deductionsHeld: held // held back from pay, not yet paid over to PF / ESI / tax
  };
}

async function savePayslipFile(payslip, userId) {
  const buffer = await buildPayslipPdf({ payslip, brand: await loadBrand() });
  const doc = await saveDocument({
    buffer,
    mimeType: 'application/pdf',
    fileName: `salary-slip-${payslip.month}-${String(payslip._id).slice(-6)}${payslip.status === 'paid' ? '-paid' : ''}.pdf`,
    kind: 'payslip',
    title: `Salary slip ${payslip.month}`,
    generated: true,
    linkedType: 'payslip',
    linkedId: payslip._id,
    userId
  });
  await Payslip.updateOne({ _id: payslip._id }, { $set: { documentId: doc._id } });
  return doc;
}

/**
 * Creates one payslip per employee for the month and books the salary cost. `items` lets the caller change a month's
 * gross, deductions or note per person; without it every active employee gets their standard pay.
 * An employee who already has a live payslip for the month is skipped, so running it twice is harmless.
 */
export async function runPayroll({ month, items } = {}, userId) {
  checkMonth(month);
  let list = items;
  if (!Array.isArray(list)) {
    const staff = await Employee.find({ isActive: true }).lean();
    list = staff.map((e) => ({ employeeId: String(e._id), gross: e.monthlySalary, deductions: e.monthlyDeduction }));
  }
  if (!list.length) throw httpError('There are no active employees to pay. Add staff first.');
  const result = { month, created: [], skipped: [], failed: [] };
  for (const item of list) {
    const employee = validId(item?.employeeId) ? await Employee.findById(item.employeeId).lean() : null;
    if (!employee) {
      result.failed.push({ name: '(unknown)', error: 'Employee not found.' });
      continue;
    }
    const slot = `${employee._id}:${month}`;
    try {
      if (await Payslip.findOne({ slot }).lean()) {
        result.skipped.push(employee.name);
        continue;
      }
      const gross = round2(item.gross);
      const deductions = round2(item.deductions || 0);
      if (!(gross > 0)) throw httpError('Gross pay must be above 0.');
      if (deductions < 0 || deductions >= gross) throw httpError('Deductions must be less than the gross pay.');
      const net = fromPaise(toPaise(gross) - toPaise(deductions));
      const created = await Payslip.create({
        month,
        employeeId: employee._id,
        employeeName: employee.name,
        designation: employee.designation || '',
        gross,
        deductions,
        net,
        note: text(item.note, 200),
        slot,
        createdBy: userId || null
      });
      try {
        const today = new Date();
        const { entry } = await postEntry({
          date: monthEnd(month) < today ? monthEnd(month) : today,
          memo: `Salary for ${monthName(month)}`,
          lines: [
            { account: CODE.salaries, debit: gross },
            { account: CODE.wagesPayable, credit: net },
            ...(deductions > 0 ? [{ account: CODE.deductionsPayable, credit: deductions }] : [])
          ],
          sourceType: 'payroll',
          sourceKey: `payroll:${created._id}`,
          sourceRef: String(created._id),
          userId
        });
        await Payslip.updateOne({ _id: created._id }, { $set: { entryId: entry._id } });
      } catch (error) {
        await Payslip.deleteOne({ _id: created._id });
        throw error;
      }
      const fresh = await Payslip.findById(created._id).lean();
      try {
        await savePayslipFile(fresh, userId);
      } catch (error) {
        console.error('Salary slip file could not be saved:', error?.message); // the books are right; the file is rebuilt on download
      }
      result.created.push(await Payslip.findById(created._id).lean());
    } catch (error) {
      if (error?.code === 11000) result.skipped.push(employee.name);
      else result.failed.push({ name: employee.name, error: error?.message || 'Could not create the payslip.' });
    }
  }
  return result;
}

export async function payPayslip(id, payload = {}, userId) {
  if (!validId(id)) throw httpError('Invalid payslip id.');
  const method = payload.method === 'cash' ? 'cash' : 'bank';
  const date = when(payload.date);
  const reference = text(payload.reference, 80);
  // Claim first: two clicks cannot pay the same payslip twice.
  const claimed = await Payslip.findOneAndUpdate({ _id: id, status: 'unpaid' }, { $set: { status: 'paid', paidAt: date, payMethod: method, payReference: reference } }, { new: true }).lean();
  if (!claimed) {
    const current = await Payslip.findById(id).lean();
    if (!current) throw httpError('Payslip not found.', 404);
    throw httpError(current.status === 'paid' ? 'This payslip is already paid.' : 'This payslip was cancelled.', 409);
  }
  try {
    const { entry } = await postEntry({
      date,
      memo: `Salary paid for ${monthName(claimed.month)}`,
      lines: [
        { account: CODE.wagesPayable, debit: claimed.net },
        { account: method === 'cash' ? CODE.cash : CODE.bank, credit: claimed.net }
      ],
      sourceType: 'salary_payment',
      sourceKey: `salpay:${claimed._id}`,
      sourceRef: String(claimed._id),
      userId
    });
    await Payslip.updateOne({ _id: claimed._id }, { $set: { payEntryId: entry._id } });
  } catch (error) {
    await Payslip.updateOne({ _id: claimed._id }, { $set: { status: 'unpaid', paidAt: null, payMethod: '', payReference: '' } });
    throw error;
  }
  const paid = await Payslip.findById(id).lean();
  try {
    await savePayslipFile(paid, userId); // a fresh slip that now says "Paid"
  } catch (error) {
    console.error('Salary slip file could not be saved:', error?.message);
  }
  return Payslip.findById(id).lean();
}

/** Cancels an unpaid payslip (a wrong amount, say): the cost is reversed and the month can be run again. */
export async function voidPayslip(id, userId) {
  if (!validId(id)) throw httpError('Invalid payslip id.');
  const slip = await Payslip.findOneAndUpdate({ _id: id, status: 'unpaid' }, { $set: { status: 'void' }, $unset: { slot: 1 } }, { new: false }).lean();
  if (!slip) {
    const current = await Payslip.findById(id).lean();
    if (!current) throw httpError('Payslip not found.', 404);
    throw httpError(current.status === 'paid' ? 'A paid payslip cannot be cancelled.' : 'This payslip is already cancelled.', 409);
  }
  try {
    if (slip.entryId) await reverseEntry(slip.entryId, { reason: `cancelled ${slip.month} payslip`, userId, allowAuto: true });
  } catch (error) {
    await Payslip.updateOne({ _id: slip._id }, { $set: { status: 'unpaid', slot: slip.slot } });
    throw error;
  }
  return Payslip.findById(id).lean();
}

/** Pays the held-back deductions (PF, ESI, TDS) over to the authority. */
export async function remitDeductions(payload = {}, userId) {
  const amount = round2(payload.amount);
  if (!(amount > 0)) throw httpError('Enter the amount paid.');
  const held = await balanceOf(CODE.deductionsPayable);
  if (toPaise(amount) > toPaise(held)) throw httpError(held > 0 ? `Only ₹${held} of deductions is waiting to be paid over.` : 'There are no deductions waiting to be paid over.');
  const method = payload.method === 'cash' ? 'cash' : 'bank';
  const { entry } = await postEntry({
    date: when(payload.date),
    memo: `Staff deductions paid to authority${payload.reference ? ` (${text(payload.reference, 60)})` : ''}`,
    lines: [
      { account: CODE.deductionsPayable, debit: amount },
      { account: method === 'cash' ? CODE.cash : CODE.bank, credit: amount }
    ],
    sourceType: 'statutory_payment',
    userId
  });
  return { entryNo: entry.entryNo, amount, remaining: await balanceOf(CODE.deductionsPayable) };
}

/** The payslip PDF. If the stored file is gone it is rebuilt from the payslip, which never changes. */
export async function payslipFile(id) {
  if (!validId(id)) throw httpError('Invalid payslip id.');
  const slip = await Payslip.findById(id).lean();
  if (!slip) throw httpError('Payslip not found.', 404);
  const doc = slip.documentId ? await FinanceDocument.findById(slip.documentId).lean() : null;
  // A slip saved before the payment says "To be paid"; once paid it is rebuilt so the file shows the payment.
  if (doc && doc.fileName.includes('-paid') === (slip.status === 'paid')) {
    try {
      return { buffer: await readDocumentFile(doc), fileName: doc.fileName };
    } catch {
      // fall through and rebuild
    }
  }
  const saved = await savePayslipFile(slip);
  return { buffer: await readDocumentFile(saved), fileName: saved.fileName };
}

const payrollService = { listEmployees, saveEmployee, listPayslips, payrollSummary, runPayroll, payPayslip, voidPayslip, remitDeductions, payslipFile };
export default payrollService;
