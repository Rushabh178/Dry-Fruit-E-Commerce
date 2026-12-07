// The accounting toolbox: the few corrections that change history. Each one needs its own permission and a reason,
// and is written to the change history with the person who made it.
//   change date  – moves a transaction (and the document behind it) to another day
//   delete       – takes a transaction out of the books; the record itself is kept, never erased
//   unpost       – reopens the latest posted bank reconciliation of an account
// A transaction cleared in a posted reconciliation is locked until that reconciliation is unposted.
import mongoose from 'mongoose';
import { Bill, BankReconciliation, FinanceAudit, JournalEntry, Payslip } from './accounting.models.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));
const paymentIdOf = (entry) => String(entry.sourceKey || '').slice('billpay:'.length);
const day = (d) => new Date(d).toISOString().slice(0, 10);
const asPaise = (n) => Math.round(Number(n || 0) * 100);

function needReason(reason) {
  const text = String(reason ?? '').trim().slice(0, 200);
  if (text.length < 3) throw httpError('Give a reason. It is kept in the change history.');
  return text;
}

const record = (entry, who) => FinanceAudit.create({ ...entry, userId: who?.id || null, userName: String(who?.name || 'Unknown user').slice(0, 80) });
const picture = (e) => ({ entryNo: e.entryNo, date: e.date, memo: e.memo, total: e.total, sourceType: e.sourceType, lines: (e.lines || []).map((l) => ({ account: l.account, debit: l.debit, credit: l.credit })) });

/** entry id → number of the posted reconciliation that cleared it. */
async function lockedEntries() {
  const posted = await BankReconciliation.find({ status: 'posted' }).lean();
  return new Map(posted.flatMap((r) => (r.cleared || []).map((key) => [key.split(':')[0], r.number])));
}

/** An online payment moved off Razorpay Clearing is two entries (the sale or refund and the transfer): they go together. */
function groupKeys(entry) {
  const found = /^(?:gw)?(sale|refund):(.+)$/.exec(entry.sourceKey || '');
  return found ? [`${found[1]}:${found[2]}`, `gw${found[1]}:${found[2]}`] : null;
}
async function groupOf(entry) {
  const keys = groupKeys(entry);
  return keys ? JournalEntry.find({ sourceKey: { $in: keys }, deletedAt: null }).sort({ entryNo: 1 }).lean() : [entry];
}

/** Why this entry may not be deleted here, or '' when it may. */
function keepReason(entry, byId) {
  if (entry.sourceType === 'bill') return 'This is a vendor bill. Use Void on the Payables page instead.';
  if (entry.sourceType === 'payroll') return 'This is a salary charge. Cancel the payslip on the Payroll page instead.';
  if (entry.sourceType === 'bill_payment' && entry.reversedBy) return 'This payment was voided, so it stays in the books.';
  if (entry.reversedBy) return `This entry was reversed. Delete the reversal${byId.get(String(entry.reversedBy)) ? ` (#${byId.get(String(entry.reversedBy)).entryNo})` : ''} first.`;
  if (entry.reversalOf && ['bill', 'bill_payment', 'payroll'].includes(byId.get(String(entry.reversalOf))?.sourceType)) return 'This cancels a voided bill, payment or payslip, so it has to stay.';
  return '';
}

async function load(id) {
  if (!validId(id)) throw httpError('Invalid transaction id.');
  const entry = await JournalEntry.findOne({ _id: id, deletedAt: null }).lean();
  if (!entry) throw httpError('Transaction not found. It may already have been deleted.', 404);
  const group = await groupOf(entry);
  const locks = await lockedEntries();
  const lock = group.map((e) => locks.get(String(e._id))).find(Boolean);
  if (lock) throw httpError(`This transaction is cleared in bank reconciliation ${lock}. Unpost that reconciliation first.`, 409);
  return { entry, group };
}

export async function listTransactions({ q = '', from, to, page = 1 } = {}) {
  const all = await JournalEntry.find({ deletedAt: null }).sort({ date: -1, entryNo: -1 }).lean();
  const byId = new Map(all.map((e) => [String(e._id), e]));
  const locks = await lockedEntries();
  const needle = String(q || '').trim().toLowerCase();
  const start = from ? new Date(`${String(from).slice(0, 10)}T00:00:00.000Z`) : null;
  const end = to ? new Date(`${String(to).slice(0, 10)}T23:59:59.999Z`) : null;
  const rows = all.filter(
    (e) =>
      (!start || new Date(e.date) >= start) &&
      (!end || new Date(e.date) <= end) &&
      (!needle || `${e.entryNo} ${e.memo} ${e.total} ${e.lines.map((l) => l.account).join(' ')}`.toLowerCase().includes(needle))
  );
  const size = 25;
  const current = Math.max(1, Number(page) || 1);
  return {
    total: rows.length,
    page: current,
    pageSize: size,
    rows: rows.slice((current - 1) * size, current * size).map((e) => {
      const keys = groupKeys(e);
      const group = keys ? all.filter((x) => keys.includes(x.sourceKey)) : [e];
      return {
        _id: String(e._id),
        ...picture(e),
        lockedBy: group.map((x) => locks.get(String(x._id))).find(Boolean) || '',
        keepReason: keepReason(e, byId),
        alsoEntries: group.filter((x) => String(x._id) !== String(e._id)).map((x) => x.entryNo)
      };
    })
  };
}

export async function changeDate(id, { date, reason } = {}, who = null) {
  const why = needReason(reason);
  const when = new Date(date);
  if (!date || Number.isNaN(when.getTime()) || when.getUTCFullYear() < 2000 || when.getUTCFullYear() > 2100) throw httpError('Choose the new date.');
  const { entry, group } = await load(id);
  if (day(entry.date) === day(when)) throw httpError('That is already the date of this transaction.');

  for (const e of group) await JournalEntry.updateOne({ _id: e._id, deletedAt: null }, { $set: { date: when } });
  // Keep the document behind the entry on the same day as the books.
  if (entry.sourceType === 'bill_payment' && paymentIdOf(entry)) await Bill.updateOne({ _id: entry.sourceRef, 'payments._id': paymentIdOf(entry) }, { $set: { 'payments.$.date': when, 'payments.$.postMonth': when.toISOString().slice(0, 7) } });
  if (entry.sourceType === 'bill') await Bill.updateOne({ _id: entry.sourceRef }, { $set: { billDate: when } });
  if (entry.sourceType === 'salary_payment') await Payslip.updateOne({ _id: entry.sourceRef }, { $set: { paidAt: when } });

  for (const e of group) {
    await record({ action: 'date_changed', ref: `#${e.entryNo}`, description: e.memo, reason: why, before: { date: e.date }, after: { date: when } }, who);
  }
  return { changed: group.map((e) => e.entryNo) };
}

/** Marks an entry deleted. Sales and refunds keep their key so the next sync does not post them again. */
async function bury(entry, who) {
  const keepKey = Boolean(groupKeys(entry));
  const claimed = await JournalEntry.findOneAndUpdate(
    { _id: entry._id, deletedAt: null },
    { $set: { deletedAt: new Date(), deletedBy: who?.id || null, ...(entry.sourceKey && !keepKey ? { sourceKey: `${entry.sourceKey}#deleted:${entry._id}` } : {}) } },
    { new: true }
  ).lean();
  if (!claimed) throw httpError('This transaction was just changed by someone else. Refresh and try again.', 409);
}

/** Deleting a payment re-opens what it paid, so Payables and Payroll agree with the books. */
async function undoPayment(entry) {
  if (entry.sourceType === 'bill_payment') {
    const payId = paymentIdOf(entry);
    const bill = validId(entry.sourceRef) ? await Bill.findById(entry.sourceRef).lean() : null;
    const payment = bill?.payments?.find((p) => String(p._id) === payId);
    if (!payment) return `Bill payment record was not found.`;
    const paid = Math.max(0, asPaise(bill.paid) - asPaise(payment.amount)) / 100;
    await Bill.updateOne({ _id: bill._id }, { $set: { paid, status: paid ? 'partial' : 'open' }, $pull: { payments: { _id: payment._id } } });
    return `${bill.billNumber} is open again.`;
  }
  if (entry.sourceType === 'salary_payment') {
    await Payslip.updateOne({ _id: entry.sourceRef, status: 'paid' }, { $set: { status: 'unpaid', paidAt: null, payMethod: '', payReference: '', payEntryId: null } });
    return 'The payslip is unpaid again.';
  }
  return '';
}

export async function deleteTransaction(id, { reason } = {}, who = null) {
  const why = needReason(reason);
  const { entry, group } = await load(id);
  const original = entry.reversalOf ? await JournalEntry.findById(entry.reversalOf).lean() : null;
  const blocked = keepReason(entry, new Map([original, entry.reversedBy ? await JournalEntry.findById(entry.reversedBy).lean() : null].filter(Boolean).map((e) => [String(e._id), e])));
  if (blocked) throw httpError(blocked, 409);

  const notes = [];
  for (const e of group) {
    await bury(e, who);
    const note = await undoPayment(e);
    if (note) notes.push(note);
    await record({ action: 'deleted', ref: `#${e.entryNo}`, description: e.memo, reason: why, before: picture(e), after: note ? { note } : null }, who);
  }
  if (original) await JournalEntry.updateOne({ _id: original._id, reversedBy: entry._id }, { $set: { reversedBy: null } });
  return { deleted: group.map((e) => e.entryNo), note: notes.join(' ') };
}

export async function unpost(id, { reason } = {}, who = null) {
  const why = needReason(reason);
  if (!validId(id)) throw httpError('Invalid reconciliation id.');
  const rec = await BankReconciliation.findById(id).lean();
  if (!rec) throw httpError('Reconciliation not found.', 404);
  if (rec.status !== 'posted') throw httpError('Only a posted reconciliation can be unposted.', 409);
  const posted = await BankReconciliation.find({ account: rec.account, status: 'posted' }).sort({ closingDate: -1, postedAt: -1 }).lean();
  if (String(posted[0]._id) !== String(rec._id)) throw httpError(`Unpost ${posted[0].number} first: reconciliations are reopened newest first.`, 409);
  const open = await BankReconciliation.findOne({ openSlot: rec.account }).lean();
  if (open) throw httpError(`${open.number} is in progress on this account. Discard it first.`, 409);

  // The journal entries that posting created for bank fees and interest are taken out again; posting recreates them.
  const entryIds = (rec.bookItems || []).map((i) => i.entryId).filter(Boolean);
  const claimed = await BankReconciliation.findOneAndUpdate(
    { _id: rec._id, status: 'posted' },
    {
      $set: {
        status: 'draft',
        openSlot: rec.account,
        cleared: (rec.cleared || []).filter((key) => !entryIds.some((e) => String(e) === key.split(':')[0])),
        bookItems: (rec.bookItems || []).map((i) => ({ ...i, entryId: null })),
        snapshot: null,
        postedAt: null,
        postedBy: null
      }
    },
    { new: true }
  ).lean();
  if (!claimed) throw httpError('This reconciliation was just changed by someone else. Refresh and try again.', 409);

  const removed = [];
  for (const entryId of entryIds) {
    const entry = await JournalEntry.findOne({ _id: entryId, deletedAt: null }).lean();
    if (!entry) continue;
    await bury(entry, who);
    removed.push(entry.entryNo);
  }
  await record(
    {
      action: 'unposted',
      ref: rec.number,
      description: `${rec.accountName}, closing ${day(rec.closingDate)}`,
      reason: why,
      before: { closingDate: rec.closingDate, statementBalance: rec.statementBalance, postedAt: rec.postedAt, postedByName: rec.snapshot?.postedByName || '', summary: rec.snapshot?.summary || null, removedEntries: removed }
    },
    who
  );
  return { number: rec.number, removedEntries: removed };
}

export async function history() {
  return FinanceAudit.find({}).sort({ createdAt: -1 }).limit(300).lean();
}

export default { listTransactions, changeDate, deleteTransaction, unpost, history };
