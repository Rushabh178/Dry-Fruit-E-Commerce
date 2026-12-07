import mongoose from 'mongoose';
import Order from '../orders/orders.model.js';
import Payment from '../payments/payments.model.js';
import { Account, Bill, Counter, FinanceDocument, FinanceSettings, Invoice, JournalEntry, PurchaseOrder, Vendor, BankReconciliation, FinanceAudit } from './accounting.models.js';
import { orderFigures } from './order-tax.js';
import { ALLOWED_UPLOAD_TYPES, buildBillPdf, buildPurchaseOrderPdf, buildVoucherPdf, readDocumentFile, saveDocument } from './documents.js';
import { FSSAI_PATTERN, GSTIN_PATTERN, PAN_PATTERN } from './gst.math.js';
import { REPORTS, buildCsv, buildPdf } from './reports.output.js';
import {
  ACCOUNT_TYPES,
  accountLedger,
  balanceSheet,
  balanceSheetWithOpening,
  fromPaise,
  generalLedger,
  ledgerTotals,
  naturalBalance,
  normalOf,
  payablesAging,
  profitAndLoss,
  reportOf,
  round2,
  toCashBasis,
  toAccrualBasis,
  toPaise,
  totalsByAccount,
  trialBalance,
  typeFrom,
  validateLines
} from './ledger.math.js';

const ObjectId = mongoose.Types.ObjectId;
const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && ObjectId.isValid(String(v));

// ── Chart of accounts (built in, can be extended) ───────────────────────────
export const SYSTEM_ACCOUNTS = [
  { code: '1000', name: 'Cash in Hand', type: 'asset' },
  { code: '1010', name: 'Bank Account', type: 'asset' },
  { code: '1100', name: 'Razorpay Clearing (money held by gateway)', type: 'asset' },
  { code: '1200', name: 'Inventory (Dry Fruit Stock)', type: 'asset' },
  { code: '2000', name: 'Accounts Payable (Vendors)', type: 'liability' },
  { code: '2100', name: 'Salaries Payable', type: 'liability' },
  { code: '2110', name: 'Staff Deductions Payable (PF / ESI / TDS)', type: 'liability' },
  { code: '2200', name: 'GST Payable - CGST', type: 'liability' },
  { code: '2210', name: 'GST Payable - SGST', type: 'liability' },
  { code: '2220', name: 'GST Payable - IGST', type: 'liability' },
  { code: '3000', name: "Owner's Capital", type: 'equity' },
  { code: '4000', name: 'Sales Revenue', type: 'income' },
  { code: '4100', name: 'Refunds to Customers', type: 'income' }, // a debit balance: it reduces income
  { code: '4200', name: 'Interest & Other Income', type: 'income' },
  { code: '5000', name: 'Cost of Goods Purchased', type: 'expense' },
  { code: '5100', name: 'Operating Expenses', type: 'expense' },
  { code: '5200', name: 'Delivery & Packaging', type: 'expense' },
  { code: '5300', name: 'Salaries & Wages', type: 'expense' },
  { code: '5310', name: 'Rent (Warehouse & Office)', type: 'expense' },
  { code: '5320', name: 'Electricity, Water & Utilities', type: 'expense' },
  { code: '5330', name: 'Hosting, Software & Subscriptions', type: 'expense' },
  { code: '5340', name: 'Marketing & Advertising', type: 'expense' },
  { code: '5350', name: 'Repairs & Maintenance', type: 'expense' },
  { code: '5360', name: 'Internet & Phone', type: 'expense' },
  { code: '5370', name: 'Professional Fees (Accountant, Legal)', type: 'expense' },
  { code: '5380', name: 'Bank Charges', type: 'expense' }
];
export const CODE = { cash: '1000', bank: '1010', gateway: '1100', inventory: '1200', payable: '2000', wagesPayable: '2100', deductionsPayable: '2110', cgst: '2200', sgst: '2210', igst: '2220', sales: '4000', refunds: '4100', salaries: '5300' };

let accountsReady = false;
let lastSync = 0;
export async function ensureAccounts() {
  if (accountsReady) return;
  for (const a of SYSTEM_ACCOUNTS) {
    await Account.updateOne({ code: a.code }, { $setOnInsert: { ...a, normalBalance: normalOf(a.type), reportType: reportOf(a.type), isSystem: true } }, { upsert: true });
  }
  accountsReady = true;
}

/** Tests wipe the database between cases; this makes the next call re-seed the built-in accounts. */
export function resetAccountingCache() {
  accountsReady = false;
  lastSync = 0;
}

/** Every account carries its normal balance side and its report, even rows saved before those fields existed. */
const withNature = (a) => ({ ...a, normalBalance: a.normalBalance || normalOf(a.type), reportType: a.reportType || reportOf(a.type) });

async function accountMap() {
  await ensureAccounts();
  const accounts = (await Account.find({}).sort({ code: 1 }).lean()).map(withNature);
  return { accounts, byCode: new Map(accounts.map((a) => [a.code, a])) };
}

export async function nextSeq(name) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { upsert: true, new: true }).lean();
  return doc.seq;
}

// ── dates ────────────────────────────────────────────────────────────────────
function parseDate(value, fallback = null) {
  if (value === undefined || value === null || value === '') return fallback;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw httpError('Invalid date.');
  return d;
}
const startOfDay = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const endOfDay = (d) => new Date(startOfDay(d).getTime() + 86400000 - 1);

// ── posting ──────────────────────────────────────────────────────────────────
const JOURNAL_BOOKS = ['auto', 'both', 'accrual', 'cash'];
/**
 * Writes one balanced journal entry. With a sourceKey the call is idempotent: posting the same
 * source twice returns the first entry instead of creating a duplicate.
 */
export async function postEntry({ date, memo, lines, sourceType = 'manual', sourceKey, sourceRef = '', userId = null, reversalOf = null, books = 'auto', _id }) {
  if (!JOURNAL_BOOKS.includes(books)) throw httpError('Choose which books this entry belongs to: both, accrual only or cash only.');
  const { byCode } = await accountMap();
  const active = new Set([...byCode.values()].filter((a) => a.isActive !== false).map((a) => a.code));
  const clean = validateLines(lines, active);
  if (!String(memo || '').trim()) throw httpError('Add a description for this entry.');
  const when = parseDate(date, new Date());
  const entryNo = await nextSeq('journal');
  try {
    const entry = await JournalEntry.create({
      ...(_id ? { _id } : {}),
      entryNo,
      date: when,
      memo: String(memo).trim().slice(0, 300),
      lines: clean.lines,
      total: clean.total,
      sourceType,
      ...(sourceKey ? { sourceKey } : {}),
      sourceRef,
      books,
      reversalOf,
      createdBy: userId || null
    });
    return { entry: entry.toObject(), existed: false };
  } catch (error) {
    if (error?.code === 11000 && sourceKey) {
      const entry = await JournalEntry.findOne({ sourceKey }).lean();
      if (entry) return { entry, existed: true };
    }
    throw error;
  }
}

/** Fixes a mistake without rewriting history: posts the mirror image and links the two. */
export async function reverseEntry(entryId, { reason = '', userId = null, allowAuto = false, date = null, sourceKey, sourceRef } = {}) {
  if (!validId(entryId)) throw httpError('Invalid entry id.');
  const original = await JournalEntry.findById(entryId).lean();
  if (!original || original.deletedAt) throw httpError('Journal entry not found.', 404);
  if (original.reversalOf) throw httpError('This entry is already a reversal. Post a new entry instead.', 409);
  if (original.reversedBy) throw httpError('This entry has already been reversed.', 409);
  if (!allowAuto && !['manual', 'opening'].includes(original.sourceType)) {
    throw httpError(
      'Entries created automatically follow their source (sale, refund, bill or payment). Fix the source, or post an adjusting entry.',
      409
    );
  }
  // Claim first so two people cannot reverse the same entry at once.
  const reversalId = new ObjectId();
  const claimed = await JournalEntry.findOneAndUpdate({ _id: original._id, reversedBy: null }, { $set: { reversedBy: reversalId } }, { new: true });
  if (!claimed) throw httpError('This entry has already been reversed.', 409);
  try {
    const { entry } = await postEntry({
      _id: reversalId,
      date: date || new Date(),
      memo: `Reversal of #${original.entryNo}${reason ? `: ${reason}` : ''} (${original.memo})`.slice(0, 300),
      lines: original.lines.map((l) => ({ account: l.account, debit: l.credit, credit: l.debit, note: l.note })),
      sourceType: 'reversal',
      sourceRef: sourceRef || String(original._id),
      ...(sourceKey ? { sourceKey } : {}),
      books: original.books || 'auto',
      userId,
      reversalOf: original._id
    });
    return entry;
  } catch (error) {
    await JournalEntry.updateOne({ _id: original._id, reversedBy: reversalId }, { $set: { reversedBy: null } });
    throw error;
  }
}

export const PAY_METHODS = { cheque: 'Cheque', bank: 'Bank transfer', upi: 'UPI', card: 'Card', cash: 'Cash' };
const monthOf = (d) => new Date(d).toISOString().slice(0, 7);
/** The journal date of a payment: the cheque date, unless it is posted to another month. */
function booksDate(date, postMonth) {
  if (monthOf(date) === postMonth) return date;
  const [year, month] = postMonth.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, postMonth > monthOf(date) ? 1 : new Date(Date.UTC(year, month, 0)).getUTCDate()));
}
/** Number of the posted bank reconciliation that cleared this entry, or ''. */
const reconciledIn = (posted, entryId) => posted.find((r) => (r.cleared || []).some((k) => k.startsWith(`${entryId}:`)))?.number || '';
function needReason(reason) {
  const text = String(reason ?? '').trim().slice(0, 200);
  if (text.length < 3) throw httpError('Give a reason. It is kept in the change history.');
  return text;
}
const recordVoid = (ref, description, reason, before, who) =>
  FinanceAudit.create({ action: 'voided', ref, description, reason, before, userId: who?.id || null, userName: String(who?.name || 'Unknown user').slice(0, 80) });

const GST_PARTS = [['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST']];
const GST_CODES = GST_PARTS.map(([key]) => CODE[key]);

/** The GST inside a sale: as saved on the order, else as invoiced, else worked out now. */
async function saleTax(payment) {
  const order = payment.orderId ? await Order.findById(payment.orderId).lean() : null;
  if (!order) return null;
  if (order.tax) return order.tax;
  const invoice = await Invoice.findOne({ orderId: order._id }).lean();
  if (invoice?.invoiceNo) return invoice;
  return orderFigures(order, await getSettings());
}

/** Posts every captured payment and every processed refund that has no ledger entry yet. */
export async function syncSalesAndRefunds({ force = false } = {}) {
  if (!force && Date.now() - lastSync < 4000) return { sales: 0, refunds: 0, skipped: true };
  lastSync = Date.now();
  await ensureAccounts();
  const [payments, existing] = await Promise.all([
    Payment.find({ status: 'captured' }).select('_id orderId amount createdAt refundStatus refundAmount refundProcessedAt razorpayPaymentId').lean(),
    JournalEntry.find({ sourceType: { $in: ['sale', 'refund', 'gateway_transfer'] } }).select('sourceKey lines date reversedBy deletedAt').lean()
  ]);
  const saleLines = new Map(existing.map((e) => [e.sourceKey, e.lines || []]));
  const have = new Set(existing.map((e) => e.sourceKey));
  const byKey = new Map(existing.map((e) => [e.sourceKey, e]));
  let sales = 0;
  let refunds = 0;
  for (const p of payments) {
    const ref = p.razorpayPaymentId || String(p._id);
    if (Number(p.amount) > 0 && !have.has(`sale:${p._id}`)) {
      const tax = await saleTax(p);
      const gst = GST_PARTS.map(([key, label]) => ({ account: CODE[key], credit: Number(tax?.[key]) || 0, note: label })).filter((l) => l.credit > 0);
      const gstPaise = gst.reduce((s, l) => s + toPaise(l.credit), 0);
      const { entry, existed } = await postEntry({
        date: p.createdAt,
        memo: `Online sale — payment ${ref}`,
        lines: [
          { account: CODE.bank, debit: p.amount },
          { account: CODE.sales, credit: fromPaise(toPaise(p.amount) - gstPaise) },
          ...gst
        ],
        sourceType: 'sale',
        sourceKey: `sale:${p._id}`,
        sourceRef: String(p._id)
      });
      saleLines.set(`sale:${p._id}`, entry.lines);
      if (!existed) sales += 1;
    }
    if (p.refundStatus === 'processed' && Number(p.refundAmount) > 0 && !have.has(`refund:${p._id}`)) {
      // A refund hands back the same share of the GST that the sale collected.
      const share = toPaise(p.refundAmount) / toPaise(p.amount);
      const gst = (saleLines.get(`sale:${p._id}`) || [])
        .filter((l) => GST_CODES.includes(l.account) && l.credit > 0)
        .map((l) => ({ account: l.account, debit: fromPaise(Math.round(toPaise(l.credit) * share)), note: l.note }))
        .filter((l) => l.debit > 0);
      const gstPaise = gst.reduce((s, l) => s + toPaise(l.debit), 0);
      const { existed } = await postEntry({
        date: p.refundProcessedAt || new Date(),
        memo: `Customer refund — payment ${ref}`,
        lines: [
          { account: CODE.refunds, debit: fromPaise(toPaise(p.refundAmount) - gstPaise) },
          ...gst,
          { account: CODE.bank, credit: p.refundAmount }
        ],
        sourceType: 'refund',
        sourceKey: `refund:${p._id}`,
        sourceRef: String(p._id)
      });
      if (!existed) refunds += 1;
    }
    // Sales and refunds posted before online money went straight to the bank sit on Razorpay Clearing (1100).
    // Move each one across so it appears in the bank reconciliation. The original entry is left as it was.
    for (const [kind, direction] of [['sale', 'debit'], ['refund', 'credit']]) {
      const old = byKey.get(`${kind}:${p._id}`);
      const amount = old && !old.reversedBy && !old.deletedAt ? (old.lines || []).find((l) => l.account === CODE.gateway && l[direction] > 0)?.[direction] : 0;
      if (!amount || have.has(`gw${kind}:${p._id}`)) continue;
      const into = kind === 'sale';
      await postEntry({
        date: old.date,
        memo: `${into ? 'Online payment received in bank' : 'Refund paid from bank'} — payment ${ref}`,
        lines: [
          { account: into ? CODE.bank : CODE.gateway, debit: amount },
          { account: into ? CODE.gateway : CODE.bank, credit: amount }
        ],
        sourceType: 'gateway_transfer',
        sourceKey: `gw${kind}:${p._id}`,
        sourceRef: String(p._id)
      });
    }
  }
  return { sales, refunds, skipped: false };
}

/** Reads keep the books current, but a posting problem must not take the reports down — Health reports it. */
async function safeSync() {
  try {
    return await syncSalesAndRefunds();
  } catch (error) {
    console.error('Ledger sync failed:', error?.message);
    return null;
  }
}

// ── reading the ledger ───────────────────────────────────────────────────────
async function entriesBetween({ from, to, upTo } = {}) {
  const query = { deletedAt: null };
  if (from || to || upTo) {
    query.date = {};
    if (from) query.date.$gte = from;
    if (to) query.date.$lte = to;
    if (upTo) query.date.$lte = upTo;
  }
  return JournalEntry.find(query).sort({ date: 1, entryNo: 1 }).lean();
}
const parseBasis = (value) => {
  const basis = String(value || 'accrual').toLowerCase();
  if (!['accrual', 'cash'].includes(basis)) throw httpError('Basis must be "cash" or "accrual".');
  return basis;
};

/** The entries of one set of books. Accrual is the journal itself; cash is derived from it (see toCashBasis). */
async function bookEntries(basis, range) {
  const entries = await entriesBetween(range);
  if (basis !== 'cash') return toAccrualBasis(entries);
  const bills = await Bill.find({}).lean(); // voided payments need their bill too
  const billByPayment = new Map();
  for (const bill of bills) for (const p of bill.payments || []) billByPayment.set(String(p._id), bill);
  return toCashBasis(entries, billByPayment);
}

/** Adds the document behind each posting: invoice number for sales and refunds, bill number for payables. */
export async function withReferences(rows) {
  const idsOf = (types) => [...new Set(rows.filter((r) => types.includes(r.sourceType)).map((r) => r.sourceRef))].filter(validId);
  const paymentIds = idsOf(['sale', 'refund', 'gateway_transfer']);
  const invoices = paymentIds.length ? await Invoice.find({ paymentId: { $in: paymentIds } }).lean() : [];
  const isVoid = (r) => r.sourceType === 'reversal' && String(r.sourceKey || '').startsWith('billvoid:');
  const bills = rows.some((r) => ['bill', 'bill_payment'].includes(r.sourceType) || isVoid(r)) ? await Bill.find({}).lean() : [];
  const invoiceOf = new Map(invoices.map((i) => [String(i.paymentId), i.invoiceNo]));
  const billOf = new Map(bills.map((b) => [String(b._id), b.billNumber]));
  for (const bill of bills) for (const p of bill.payments || []) billOf.set(`billpay:${p._id}`, bill.billNumber).set(`billvoid:${p._id}`, bill.billNumber);
  const vendorOf = new Map(bills.map((b) => [b.billNumber, b.vendorName]));
  return rows.map(({ sourceRef, sourceKey, ...row }) => {
    const reference =
      (['sale', 'refund', 'gateway_transfer'].includes(row.sourceType) ? invoiceOf.get(sourceRef) : row.sourceType === 'bill' ? billOf.get(sourceRef) : row.sourceType === 'bill_payment' || isVoid({ ...row, sourceKey }) ? billOf.get(sourceKey) : '') || '';
    return { ...row, reference, party: vendorOf.get(reference) || '' };
  });
}

// ── company letterhead (name, address, logo) for reports and PDFs ──
const dateOnly = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export async function getSettings() {
  const row = (await FinanceSettings.findOne({ key: 'main' }).lean()) || {};
  return {
    companyName: row.companyName || 'NutriGold',
    legalName: row.legalName || '',
    address: row.address || '',
    state: row.state || '',
    gstin: row.gstin || '',
    pan: row.pan || '',
    defaultGstRate: row.defaultGstRate ?? 5,
    fssaiNumber: row.fssaiNumber || '',
    fssaiExpiry: dateOnly(row.fssaiExpiry),
    licences: (row.licences || []).map((l) => ({ name: l.name || '', number: l.number || '', validTill: dateOnly(l.validTill) })),
    invoicePrefix: row.invoicePrefix || 'NG',
    invoiceTerms: row.invoiceTerms || '',
    phone: row.phone || '',
    email: row.email || '',
    logoDocId: row.logoDocId ? String(row.logoDocId) : null
  };
}

/** Brand for PDFs. A missing or unreadable logo only means the name is printed as text. */
export async function loadBrand() {
  const s = await getSettings();
  let logo = null;
  if (s.logoDocId && validId(s.logoDocId)) {
    try {
      const doc = await FinanceDocument.findById(s.logoDocId).lean();
      if (doc) logo = await readDocumentFile(doc);
    } catch (error) {
      console.error('Logo could not be read:', error?.message);
    }
  }
  return { name: s.companyName, address: s.address, gstin: s.gstin, fssai: s.fssaiNumber, phone: s.phone, email: s.email, logo };
}

const isPng = (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

const flatten = (entries) =>
  entries.flatMap((e) =>
    e.lines.map((l) => ({
      account: l.account,
      debit: l.debit,
      credit: l.credit,
      date: e.date,
      entryNo: e.entryNo,
      entryId: String(e._id),
      memo: e.memo,
      note: l.note,
      sourceType: e.sourceType,
      sourceRef: e.sourceRef,
      sourceKey: e.sourceKey
    }))
  );

function cleanItems(raw) {
  if (!Array.isArray(raw) || !raw.length) throw httpError('Add at least one item.');
  return raw.map((item, i) => {
    const description = String(item.description || '').trim();
    const quantity = Number(item.quantity);
    const unitCost = Number(item.unitCost);
    if (!description) throw httpError(`Item ${i + 1}: add a description.`);
    if (!(quantity > 0)) throw httpError(`Item ${i + 1}: quantity must be above 0.`);
    if (!(unitCost >= 0)) throw httpError(`Item ${i + 1}: rate cannot be negative.`);
    return { description: description.slice(0, 200), quantity, unit: String(item.unit || 'kg').trim().slice(0, 12), unitCost: round2(unitCost) };
  });
}
const itemsTotal = (items) => fromPaise(items.reduce((s, i) => s + Math.round(i.quantity * toPaise(i.unitCost)), 0));

async function getPo(id) {
  if (!validId(id)) throw httpError('Invalid purchase order id.');
  const po = await PurchaseOrder.findById(id).lean();
  if (!po) throw httpError('Purchase order not found.', 404);
  return po;
}

const accountingService = {
  // ── chart of accounts ──
  async listAccounts({ basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { accounts } = await accountMap();
    const totals = totalsByAccount(flatten(await bookEntries(basis)));
    return accounts.map((a) => {
      const t = totals.get(a.code) || { debit: 0, credit: 0 };
      return { ...a, used: totals.has(a.code), debit: fromPaise(t.debit), credit: fromPaise(t.credit), balance: fromPaise(naturalBalance(a.type, t.debit, t.credit)) };
    });
  },

  /**
   * Adds a general-ledger account. Choose the side it normally carries (debit / credit) and the report it belongs on
   * (balance sheet / income statement); a credit-side balance-sheet account is a liability unless group is "equity".
   * The older { code, name, type } form still works.
   */
  async createAccount({ code, name, type, normalBalance, reportType, group, description }) {
    const cleanCode = String(code || '').trim();
    if (!/^\d{4,6}$/.test(cleanCode)) throw httpError('Account code must be 4 to 6 digits.');
    if (!String(name || '').trim()) throw httpError('Account name is required.');
    let kind;
    if (normalBalance || reportType) kind = typeFrom({ normalBalance, reportType, group });
    else if (ACCOUNT_TYPES.includes(type)) kind = type;
    else throw httpError('Choose the normal balance (debit or credit) and the report (balance sheet or income statement).');
    await ensureAccounts();
    try {
      const created = await Account.create({
        code: cleanCode,
        name: String(name).trim().slice(0, 80),
        type: kind,
        normalBalance: normalOf(kind),
        reportType: reportOf(kind),
        description: String(description || '').trim().slice(0, 200)
      });
      return withNature(created.toObject());
    } catch (error) {
      if (error?.code === 11000) throw httpError('That account code already exists.', 409);
      throw error;
    }
  },

  async updateAccount(id, { name, isActive, normalBalance, reportType, group, description }) {
    if (!validId(id)) throw httpError('Invalid account id.');
    const account = await Account.findById(id).lean();
    if (!account) throw httpError('Account not found.', 404);
    const patch = {};
    if (name !== undefined) {
      if (!String(name).trim()) throw httpError('Account name is required.');
      patch.name = String(name).trim().slice(0, 80);
    }
    if (description !== undefined) patch.description = String(description).trim().slice(0, 200);
    if (isActive !== undefined) {
      if (account.isSystem && isActive === false) throw httpError('Built-in accounts cannot be switched off.', 409);
      patch.isActive = Boolean(isActive);
    }
    if (normalBalance !== undefined || reportType !== undefined || group !== undefined) {
      const now = withNature(account);
      const kind = typeFrom({
        normalBalance: normalBalance ?? now.normalBalance,
        reportType: reportType ?? now.reportType,
        group: group ?? (account.type === 'equity' ? 'equity' : 'liability')
      });
      if (kind !== account.type) {
        // Re-typing an account that already has postings would silently rewrite every past report.
        if (account.isSystem) throw httpError('Built-in accounts keep their type.', 409);
        if (await JournalEntry.findOne({ 'lines.account': account.code }).lean()) {
          throw httpError('This account already has postings, so its type can no longer change. Add a new account instead.', 409);
        }
        patch.type = kind;
        patch.normalBalance = normalOf(kind);
        patch.reportType = reportOf(kind);
      }
    }
    const updated = await Account.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean();
    if (!updated) throw httpError('Account not found.', 404);
    return withNature(updated);
  },

  // ── journal ──
  async listJournal({ from, to, q = '', page = 1, limit = 25, sourceType, books } = {}) {
    await safeSync();
    const query = { deletedAt: null };
    const f = parseDate(from);
    const t = parseDate(to);
    if (f || t) query.date = { ...(f ? { $gte: startOfDay(f) } : {}), ...(t ? { $lte: endOfDay(t) } : {}) };
    if (sourceType && sourceType !== 'all') query.sourceType = sourceType;
    let entries = await JournalEntry.find(query).sort({ date: -1, entryNo: -1 }).lean();
    // Only the entries that make up one book (the cash book is worked out the same way the reports do it).
    if (books === 'accrual') entries = toAccrualBasis(entries);
    else if (books === 'cash') entries = entries.filter((e) => toCashBasis([e]).length > 0);
    const needle = String(q || '').trim().toLowerCase();
    if (needle) {
      entries = entries.filter((e) => `${e.entryNo} ${e.memo} ${e.sourceRef} ${e.lines.map((l) => l.account).join(' ')}`.toLowerCase().includes(needle));
    }
    const size = Math.min(100, Math.max(1, Number(limit) || 25));
    const current = Math.max(1, Number(page) || 1);
    return { total: entries.length, page: current, pageSize: size, rows: entries.slice((current - 1) * size, current * size) };
  },

  postManual({ date, memo, lines, books }, userId) {
    return postEntry({ date, memo, lines, books: books || 'auto', sourceType: 'manual', userId }).then((r) => r.entry);
  },

  reverse(entryId, { reason } = {}, userId) {
    return reverseEntry(entryId, { reason: String(reason || '').trim(), userId });
  },

  // ── ledger / reports ──
  async accountLedger(code, { from, to, basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { byCode } = await accountMap();
    const account = byCode.get(String(code));
    if (!account) throw httpError('Account not found.', 404);
    const fromDate = parseDate(from);
    const toDate = parseDate(to);
    const f = fromDate ? startOfDay(fromDate) : null;
    const t = toDate ? endOfDay(toDate) : null;
    const mine = flatten(await bookEntries(basis)).filter((l) => l.account === account.code);
    const before = f ? mine.filter((l) => new Date(l.date) < f) : [];
    const within = mine.filter((l) => (!f || new Date(l.date) >= f) && (!t || new Date(l.date) <= t));
    const ledger = accountLedger(account.type, before, within);
    ledger.rows = await withReferences(ledger.rows);
    return { basis, account: { code: account.code, name: account.name, type: account.type, normalBalance: account.normalBalance, reportType: account.reportType }, ...ledger };
  },

  /**
   * With `from`, the trial balance shows each account's opening balance (everything before that day), the debits and
   * credits of the period, and the closing balance at `asOf`. Without it the opening is nil and the period is everything.
   */
  async trialBalance({ asOf, from, basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { accounts } = await accountMap();
    const d = parseDate(asOf);
    const upTo = d ? endOfDay(d) : null;
    const fromDate = parseDate(from);
    const f = fromDate ? startOfDay(fromDate) : null;
    const within = flatten(await bookEntries(basis, { from: f, upTo }));
    const prior = f ? flatten(await bookEntries(basis, { upTo: new Date(f.getTime() - 1) })) : [];
    return { basis, from: f, asOf: upTo || new Date(), hasOpening: Boolean(f), ...trialBalance(accounts, within, prior) };
  },

  /** With `from`, every line also shows its balance at the start of the period (brought forward) next to the closing one. */
  async balanceSheet({ asOf, from, basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { accounts } = await accountMap();
    const d = parseDate(asOf);
    const upTo = d ? endOfDay(d) : null;
    const fromDate = parseDate(from);
    const f = fromDate ? startOfDay(fromDate) : null;
    const closing = flatten(await bookEntries(basis, { upTo }));
    if (!f) return { basis, asOf: upTo || new Date(), hasOpening: false, ...balanceSheet(accounts, closing) };
    const opening = closing.filter((l) => new Date(l.date) < f);
    return { basis, from: f, asOf: upTo || new Date(), ...balanceSheetWithOpening(accounts, closing, opening) };
  },

  /** Every account's ledger for a period: balance brought forward, each posting with a running balance, balance carried forward. */
  async generalLedgerReport({ from, to, basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { accounts } = await accountMap();
    const fromDate = parseDate(from);
    const toDate = parseDate(to);
    const f = fromDate ? startOfDay(fromDate) : null;
    const t = toDate ? endOfDay(toDate) : null;
    const all = flatten(await bookEntries(basis, { upTo: t }));
    const before = f ? all.filter((l) => new Date(l.date) < f) : [];
    const within = f ? all.filter((l) => new Date(l.date) >= f) : all;
    const list = generalLedger(accounts, before, within);
    // Look up invoice and bill numbers once for the whole report, then hand the rows back to their accounts.
    const referenced = await withReferences(list.flatMap((a) => a.rows));
    let next = 0;
    for (const a of list) a.rows = referenced.slice(next, (next += a.rows.length));
    return { basis, from: f, to: t, accounts: list, totals: ledgerTotals(list) };
  },

  async profitAndLoss({ from, to, basis: rawBasis } = {}) {
    const basis = parseBasis(rawBasis);
    await safeSync();
    const { accounts } = await accountMap();
    const fromDate = parseDate(from);
    const toDate = parseDate(to);
    const f = fromDate ? startOfDay(fromDate) : null;
    const t = toDate ? endOfDay(toDate) : null;
    return { basis, from: f, to: t, ...profitAndLoss(accounts, flatten(await bookEntries(basis, { from: f, to: t }))) };
  },

  /**
   * A report as a downloadable file. report = trial | balance | pl | ledger | aging | pack (the three statements together).
   * Dates: `from`/`to` bound the period; the trial balance and balance sheet close at `asOf` (default `to`) and, when
   * `from` is given, also show the opening (brought-forward) position.
   */
  async exportReport({ report = 'pack', format = 'pdf', basis: rawBasis, from, to, asOf, view } = {}) {
    const basis = parseBasis(rawBasis);
    if (!['pdf', 'csv'].includes(format)) throw httpError('Choose pdf or csv.');
    const names = report === 'pack' ? ['trial', 'balance', 'pl'] : [report];
    if (names.some((n) => !REPORTS[n])) throw httpError('Unknown report.');
    const upTo = asOf || to;
    const runners = {
      trial: () => accountingService.trialBalance({ asOf: upTo, from, basis }),
      balance: () => accountingService.balanceSheet({ asOf: upTo, from, basis }),
      pl: () => accountingService.profitAndLoss({ from, to, basis }),
      ledger: async () => ({ ...(await accountingService.generalLedgerReport({ from, to, basis })), view: view === 'concise' ? 'concise' : 'detail' }),
      aging: () => accountingService.payablesAging()
    };
    const reports = [];
    for (const name of names) reports.push({ report: name, data: await runners[name]() });
    const brand = await loadBrand();
    const meta = { basis, from: parseDate(from), to: parseDate(to), asOf: parseDate(upTo), generatedAt: new Date() };
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `${report === 'pack' ? 'financial-statements' : REPORTS[report].toLowerCase().replace(/[^a-z]+/g, '-')}-${report === 'aging' ? '' : `${basis}-`}${stamp}`.replace(/-+/g, '-');
    if (format === 'csv') return { buffer: Buffer.from(buildCsv(reports, brand, meta), 'utf8'), mimeType: 'text/csv; charset=utf-8', fileName: `${base}.csv` };
    return { buffer: await buildPdf(reports, brand, meta), mimeType: 'application/pdf', fileName: `${base}.pdf` };
  },

  getSettings,

  async saveSettings(payload = {}) {
    const text = (v, max) => String(v ?? '').trim().slice(0, max);
    const upper = (v, max) => text(v, max).toUpperCase().replace(/\s+/g, '');
    const gstin = upper(payload.gstin, 15);
    const pan = upper(payload.pan, 10);
    const fssaiNumber = upper(payload.fssaiNumber, 14);
    if (gstin && !GSTIN_PATTERN.test(gstin)) throw httpError('That GSTIN is not valid. It is 15 characters, like 27AAAAA0000A1Z5.');
    if (pan && !PAN_PATTERN.test(pan)) throw httpError('That PAN is not valid. It is 10 characters, like AAAAA0000A.');
    if (fssaiNumber && !FSSAI_PATTERN.test(fssaiNumber)) throw httpError('An FSSAI licence number is 14 digits.');
    const rate = payload.defaultGstRate === undefined || payload.defaultGstRate === '' ? 5 : Number(payload.defaultGstRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 40) throw httpError('The default GST rate must be between 0 and 40.');
    const when = (v, label) => {
      if (!v) return null;
      const d = new Date(v);
      if (Number.isNaN(d.getTime())) throw httpError(`${label}: that date is not valid.`);
      return d;
    };
    const licences = (Array.isArray(payload.licences) ? payload.licences : []).slice(0, 12).map((l, i) => {
      const name = text(l?.name, 80);
      if (!name) throw httpError(`Licence ${i + 1}: give it a name.`);
      return { name, number: text(l?.number, 60), validTill: when(l?.validTill, `Licence ${i + 1}`) };
    });
    const prefix = upper(payload.invoicePrefix, 6).replace(/[^A-Z0-9]/g, '') || 'NG';
    const set = {
      companyName: text(payload.companyName, 80) || 'NutriGold',
      legalName: text(payload.legalName, 120),
      address: text(payload.address, 200),
      state: text(payload.state, 40),
      gstin,
      pan,
      defaultGstRate: rate,
      fssaiNumber,
      fssaiExpiry: when(payload.fssaiExpiry, 'FSSAI expiry'),
      licences,
      invoicePrefix: prefix,
      invoiceTerms: text(payload.invoiceTerms, 600),
      phone: text(payload.phone, 30),
      email: text(payload.email, 80)
    };
    await FinanceSettings.findOneAndUpdate({ key: 'main' }, { $set: set }, { upsert: true });
    return getSettings();
  },

  /** PNG or JPEG only (that is what the PDF writer can embed). The file is checked, not just its label. */
  async uploadLogo(file, userId) {
    if (!file?.buffer?.length) throw httpError('Choose an image file.');
    if (file.buffer.length > 1024 * 1024) throw httpError('The logo must be under 1 MB.');
    const png = isPng(file.buffer);
    if (!png && !isJpeg(file.buffer)) throw httpError('Upload the logo as a PNG or JPG image.');
    const doc = await saveDocument({
      buffer: file.buffer,
      mimeType: png ? 'image/png' : 'image/jpeg',
      fileName: `company-logo.${png ? 'png' : 'jpg'}`,
      kind: 'logo',
      title: 'Company logo',
      userId
    });
    await FinanceSettings.findOneAndUpdate({ key: 'main' }, { $set: { logoDocId: doc._id } }, { upsert: true });
    return getSettings();
  },

  async getLogo() {
    const s = await getSettings();
    if (!s.logoDocId || !validId(s.logoDocId)) return null;
    const doc = await FinanceDocument.findById(s.logoDocId).lean();
    if (!doc) return null;
    try {
      return { mimeType: doc.mimeType, buffer: await readDocumentFile(doc) };
    } catch {
      return null;
    }
  },

  async removeLogo() {
    await FinanceSettings.findOneAndUpdate({ key: 'main' }, { $set: { logoDocId: null } }, { upsert: true });
    return getSettings();
  },

  async payablesAging() {
    const bills = await Bill.find({ status: { $in: ['open', 'partial'] } }).populate('vendorId', 'name').lean();
    return payablesAging(bills.map((b) => ({ ...b, vendorName: b.vendorId?.name || '' })));
  },

  // ── vendors ──
  listVendors: () => Vendor.find({}).sort({ name: 1 }).lean(),

  async saveVendor(id, payload) {
    const data = {
      name: String(payload.name || '').trim(),
      contact: String(payload.contact || '').trim(),
      phone: String(payload.phone || '').trim(),
      email: String(payload.email || '').trim(),
      gstin: String(payload.gstin || '').trim().toUpperCase(),
      address: String(payload.address || '').trim(),
      ...(payload.isActive !== undefined ? { isActive: Boolean(payload.isActive) } : {})
    };
    if (!data.name) throw httpError('Vendor name is required.');
    if (data.gstin && !/^[0-9A-Z]{15}$/.test(data.gstin)) throw httpError('GSTIN must be 15 letters/digits.');
    if (id) {
      if (!validId(id)) throw httpError('Invalid vendor id.');
      const v = await Vendor.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
      if (!v) throw httpError('Vendor not found.', 404);
      return v;
    }
    return (await Vendor.create(data)).toObject();
  },

  // ── purchase orders ──
  async listPurchaseOrders({ status } = {}) {
    const query = status && status !== 'all' ? { status } : {};
    const rows = await PurchaseOrder.find(query).sort({ createdAt: -1 }).populate('vendorId', 'name').lean();
    const docs = await FinanceDocument.find({ linkedType: 'purchase_order', linkedId: { $in: rows.map((r) => String(r._id)) } }).select('linkedId').lean();
    const withDoc = new Set(docs.map((d) => d.linkedId));
    return rows.map((r) => ({
      ...r,
      vendor: r.vendorId ? { _id: r.vendorId._id, name: r.vendorId.name } : null,
      vendorId: String(r.vendorId?._id || r.vendorId),
      hasDocument: withDoc.has(String(r._id))
    }));
  },

  async createPurchaseOrder(payload, userId) {
    const vendor = validId(payload.vendorId) ? await Vendor.findById(payload.vendorId).lean() : null;
    if (!vendor || vendor.isActive === false) throw httpError('Choose an active vendor.');
    const items = cleanItems(payload.items);
    const orderDate = parseDate(payload.orderDate, new Date());
    const expectedDate = parseDate(payload.expectedDate);
    if (expectedDate && expectedDate < startOfDay(orderDate)) throw httpError('Expected date cannot be before the order date.');
    const po = await PurchaseOrder.create({
      poNumber: `PO-${String(await nextSeq('po')).padStart(4, '0')}`,
      vendorId: vendor._id,
      orderDate,
      expectedDate,
      items,
      total: itemsTotal(items),
      notes: String(payload.notes || '').trim().slice(0, 500),
      createdBy: userId || null
    });
    return po.toObject();
  },

  async updatePurchaseOrder(id, payload) {
    const po = await getPo(id);
    if (po.status !== 'draft') throw httpError('Only draft purchase orders can be edited.', 409);
    const items = cleanItems(payload.items ?? po.items);
    const vendor = payload.vendorId ? await Vendor.findById(payload.vendorId).lean() : null;
    if (payload.vendorId && !vendor) throw httpError('Vendor not found.');
    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: po._id, status: 'draft' },
      {
        $set: {
          items,
          total: itemsTotal(items),
          ...(vendor ? { vendorId: vendor._id } : {}),
          ...(payload.expectedDate !== undefined ? { expectedDate: parseDate(payload.expectedDate) } : {}),
          ...(payload.notes !== undefined ? { notes: String(payload.notes).trim().slice(0, 500) } : {})
        }
      },
      { new: true }
    ).lean();
    if (!updated) throw httpError('Only draft purchase orders can be edited.', 409);
    return updated;
  },

  /** draft → approved, and the PO document is written to the finance folder. */
  async approvePurchaseOrder(id, userId) {
    if (!validId(id)) throw httpError('Invalid purchase order id.');
    const po = await PurchaseOrder.findOneAndUpdate({ _id: id, status: 'draft' }, { $set: { status: 'approved' } }, { new: true }).lean();
    if (!po) {
      await getPo(id);
      throw httpError('Only draft purchase orders can be approved.', 409);
    }
    const vendor = await Vendor.findById(po.vendorId).lean();
    let document = null;
    try {
      const buffer = await buildPurchaseOrderPdf({ po, vendor, brand: await loadBrand() });
      document = await saveDocument({
        buffer,
        mimeType: 'application/pdf',
        fileName: `${po.poNumber}.pdf`,
        kind: 'purchase_order',
        title: `Purchase order ${po.poNumber} — ${vendor?.name || ''}`.trim(),
        generated: true,
        linkedType: 'purchase_order',
        linkedId: po._id,
        userId
      });
    } catch (error) {
      console.error('PO document could not be saved:', error?.message);
    }
    return { po, document: document ? document.toObject() : null };
  },

  async receivePurchaseOrder(id) {
    if (!validId(id)) throw httpError('Invalid purchase order id.');
    const po = await PurchaseOrder.findOneAndUpdate({ _id: id, status: 'approved' }, { $set: { status: 'received', receivedAt: new Date() } }, { new: true }).lean();
    if (!po) {
      await getPo(id);
      throw httpError('Only approved purchase orders can be marked received.', 409);
    }
    return po;
  },

  async cancelPurchaseOrder(id) {
    if (!validId(id)) throw httpError('Invalid purchase order id.');
    const po = await PurchaseOrder.findOneAndUpdate({ _id: id, status: { $in: ['draft', 'approved'] } }, { $set: { status: 'cancelled' } }, { new: true }).lean();
    if (!po) {
      await getPo(id);
      throw httpError('Received or billed purchase orders cannot be cancelled.', 409);
    }
    return po;
  },

  /** Turns an approved/received PO into a vendor bill (payable). */
  async billPurchaseOrder(id, payload = {}, userId) {
    const po = await getPo(id);
    const claimed = await PurchaseOrder.findOneAndUpdate({ _id: po._id, status: { $in: ['approved', 'received'] } }, { $set: { status: 'billed' } }, { new: false }).lean();
    if (!claimed) throw httpError('Only approved or received purchase orders can be billed.', 409);
    try {
      const bill = await accountingService.createBill(
        {
          vendorId: po.vendorId,
          poId: po._id,
          vendorInvoiceNo: payload.vendorInvoiceNo,
          billDate: payload.billDate,
          dueDate: payload.dueDate,
          lines: po.items.map((i) => ({ description: i.description, quantity: i.quantity, unitCost: i.unitCost, account: payload.account || CODE.inventory })),
          notes: `Against ${po.poNumber}`
        },
        userId
      );
      await PurchaseOrder.updateOne({ _id: po._id }, { $set: { billId: bill._id } });
      return bill;
    } catch (error) {
      await PurchaseOrder.updateOne({ _id: po._id, status: 'billed' }, { $set: { status: claimed.status } });
      throw error;
    }
  },

  // ── bills (accounts payable) ──
  async listBills({ status, kind } = {}) {
    const query = status && status !== 'all' ? { status } : {};
    let rows = await Bill.find(query).sort({ dueDate: 1 }).populate('vendorId', 'name').lean();
    if (kind === 'expense') {
      // Running costs only: every line of the bill goes to an expense account (rent, hosting, utilities…).
      const { byCode } = await accountMap();
      rows = rows.filter((b) => b.lines.length && b.lines.every((l) => byCode.get(l.account)?.type === 'expense'));
    }
    const now = Date.now();
    // Which bills already have the vendor's own invoice filed against them.
    const invoices = await FinanceDocument.find({ kind: 'vendor_invoice', linkedType: 'bill' }).sort({ createdAt: 1 }).lean();
    const invoiceOf = new Map();
    for (const d of invoices) {
      const key = String(d.linkedId);
      const entry = invoiceOf.get(key) || { count: 0, latest: null };
      entry.count += 1;
      entry.latest = String(d._id);
      invoiceOf.set(key, entry);
    }
    return rows.map((b) => ({
      ...b,
      vendorInvoiceCount: invoiceOf.get(String(b._id))?.count || 0,
      vendorInvoiceDocId: invoiceOf.get(String(b._id))?.latest || null,
      vendorName: b.vendorId?.name || '',
      vendorId: String(b.vendorId?._id || b.vendorId),
      balance: fromPaise(toPaise(b.total) - toPaise(b.paid)),
      overdue: ['open', 'partial'].includes(b.status) && new Date(b.dueDate).getTime() < now
    }));
  },

  async createBill(payload, userId, { recurringKey } = {}) {
    const vendor = validId(payload.vendorId) ? await Vendor.findById(payload.vendorId).lean() : null;
    if (!vendor) throw httpError('Choose a vendor.');
    const { byCode } = await accountMap();
    const rawLines = Array.isArray(payload.lines) ? payload.lines : [];
    if (!rawLines.length) throw httpError('Add at least one bill line.');
    const lines = rawLines.map((l, i) => {
      const description = String(l.description || '').trim();
      const quantity = Number(l.quantity);
      const unitCost = Number(l.unitCost);
      const account = String(l.account || CODE.inventory);
      if (!description) throw httpError(`Line ${i + 1}: add a description.`);
      if (!(quantity > 0)) throw httpError(`Line ${i + 1}: quantity must be above 0.`);
      if (!(unitCost >= 0)) throw httpError(`Line ${i + 1}: cost cannot be negative.`);
      const target = byCode.get(account);
      if (!target || target.isActive === false || !['asset', 'expense'].includes(target.type)) {
        throw httpError(`Line ${i + 1}: costs must go to an asset or expense account.`);
      }
      return { description: description.slice(0, 200), quantity, unitCost: round2(unitCost), account };
    });
    const total = fromPaise(lines.reduce((s, l) => s + Math.round(l.quantity * toPaise(l.unitCost)), 0));
    if (!(total > 0)) throw httpError('The bill total must be above 0.');
    const billDate = parseDate(payload.billDate, new Date());
    const dueDate = parseDate(payload.dueDate, new Date(billDate.getTime() + 30 * 86400000));
    if (dueDate < startOfDay(billDate)) throw httpError('Due date cannot be before the bill date.');

    const bill = await Bill.create({
      billNumber: `BILL-${String(await nextSeq('bill')).padStart(4, '0')}`,
      vendorId: vendor._id,
      poId: validId(payload.poId) ? payload.poId : null,
      vendorInvoiceNo: String(payload.vendorInvoiceNo || '').trim().slice(0, 60),
      billDate,
      dueDate,
      lines,
      total,
      notes: String(payload.notes || '').trim().slice(0, 500),
      ...(recurringKey ? { recurringKey } : {}),
      createdBy: userId || null
    });
    try {
      // Dr each cost account, Cr Accounts Payable
      const byAccount = new Map();
      for (const l of lines) byAccount.set(l.account, (byAccount.get(l.account) || 0) + Math.round(l.quantity * toPaise(l.unitCost)));
      const { entry } = await postEntry({
        date: billDate,
        memo: `Vendor bill ${bill.billNumber} — ${vendor.name}`,
        lines: [...[...byAccount].map(([account, paise]) => ({ account, debit: fromPaise(paise) })), { account: CODE.payable, credit: total }],
        sourceType: 'bill',
        sourceKey: `bill:${bill._id}`,
        sourceRef: String(bill._id),
        userId
      });
      bill.entryId = entry._id;
      await bill.save();
    } catch (error) {
      await Bill.deleteOne({ _id: bill._id });
      throw error;
    }
    // The bill record goes into the finance folder. If the file cannot be written, the bill still stands.
    try {
      const po = bill.poId ? await PurchaseOrder.findById(bill.poId).select('poNumber').lean() : null;
      await saveDocument({
        buffer: await buildBillPdf({ bill: bill.toObject(), vendor, po, brand: await loadBrand() }),
        mimeType: 'application/pdf',
        fileName: `${bill.billNumber}.pdf`,
        kind: 'bill',
        title: `Vendor bill ${bill.billNumber} — ${vendor.name}`,
        generated: true,
        linkedType: 'bill',
        linkedId: bill._id,
        userId
      });
    } catch (error) {
      console.error('Bill document could not be saved:', error?.message);
    }
    return bill.toObject();
  },

  async payBill(id, payload, userId) {
    if (!validId(id)) throw httpError('Invalid bill id.');
    const bill = await Bill.findById(id).lean();
    if (!bill) throw httpError('Bill not found.', 404);
    if (!['open', 'partial'].includes(bill.status)) throw httpError(bill.status === 'paid' ? 'This bill is already paid.' : 'This bill is void.', 409);
    const amount = round2(payload.amount);
    const balance = toPaise(bill.total) - toPaise(bill.paid);
    if (!(amount > 0)) throw httpError('Enter the amount paid.');
    if (toPaise(amount) > balance) throw httpError(`You can pay at most ${fromPaise(balance)} on this bill.`);
    const method = PAY_METHODS[payload.method] ? payload.method : 'bank';
    const date = parseDate(payload.date, new Date());
    const reference = String(payload.reference || '').trim().slice(0, 80);
    if (method === 'cheque' && !reference) throw httpError('Enter the cheque number.');
    const postMonth = String(payload.postMonth || '') || monthOf(date);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(postMonth)) throw httpError('Choose the post month.');
    const vendor = await Vendor.findById(bill.vendorId).lean();
    const payee = String(payload.payee || '').trim().slice(0, 120) || vendor?.name || '';
    const paidTotal = fromPaise(toPaise(bill.paid) + toPaise(amount));
    const status = toPaise(paidTotal) === toPaise(bill.total) ? 'paid' : 'partial';
    const payId = new ObjectId();

    // Compare-and-swap on the amount already paid: two simultaneous payments cannot both succeed.
    const updated = await Bill.findOneAndUpdate(
      { _id: bill._id, paid: bill.paid, status: { $in: ['open', 'partial'] } },
      {
        $set: { paid: paidTotal, status },
        $push: { payments: { _id: payId, amount, date, method, reference, payee, postMonth, by: userId || null } }
      },
      { new: true }
    ).lean();
    if (!updated) throw httpError('This bill was just changed by someone else. Refresh and try again.', 409);

    let entry;
    try {
      ({ entry } = await postEntry({
        date: booksDate(date, postMonth),
        memo: `Payment on ${bill.billNumber}${payee ? ` to ${payee}` : ''}${method === 'cheque' ? `, cheque ${reference}` : ''}`,
        lines: [
          { account: CODE.payable, debit: amount },
          { account: method === 'cash' ? CODE.cash : CODE.bank, credit: amount }
        ],
        sourceType: 'bill_payment',
        sourceKey: `billpay:${payId}`,
        sourceRef: String(bill._id),
        userId
      }));
    } catch (error) {
      await Bill.updateOne({ _id: bill._id }, { $set: { paid: bill.paid, status: bill.status }, $pull: { payments: { _id: payId } } });
      throw error;
    }

    // Voucher into the finance folder. If the file cannot be written the payment still stands.
    let document = null;
    let warning = '';
    try {
      const number = `PV-${String(await nextSeq('voucher')).padStart(4, '0')}`;
      const buffer = await buildVoucherPdf({ bill: updated, vendor, payment: { amount, date, method, reference, payee, postMonth }, number, brand: await loadBrand() });
      document = await saveDocument({
        buffer,
        mimeType: 'application/pdf',
        fileName: `${number}-${bill.billNumber}.pdf`,
        kind: 'payment_voucher',
        title: `Payment voucher ${number} — ${bill.billNumber}`,
        generated: true,
        linkedType: 'bill',
        linkedId: bill._id,
        userId
      });
    } catch (error) {
      console.error('Voucher could not be saved:', error?.message);
      warning = 'Payment recorded, but the voucher file could not be saved.';
    }
    await Bill.updateOne(
      { _id: bill._id, 'payments._id': payId },
      { $set: { 'payments.$.entryId': entry._id, ...(document ? { 'payments.$.documentId': document._id } : {}) } }
    );
    return { bill: await Bill.findById(bill._id).lean(), entryNo: entry.entryNo, document: document ? document.toObject() : null, warning };
  },

  /** One bill with its lines and every payment: who was paid, how, cheque date, post month and bank status. */
  async getBill(id) {
    if (!validId(id)) throw httpError('Invalid bill id.');
    const bill = await Bill.findById(id).lean();
    if (!bill) throw httpError('Bill not found.', 404);
    const ids = [bill.entryId, ...(bill.payments || []).map((p) => p.entryId)].filter(Boolean);
    const [vendor, { byCode }, posted, entries] = await Promise.all([
      Vendor.findById(bill.vendorId).lean(),
      accountMap(),
      BankReconciliation.find({ status: 'posted' }).lean(),
      JournalEntry.find({ _id: { $in: ids } }).lean()
    ]);
    const entryOf = new Map(entries.map((e) => [String(e._id), e]));
    return {
      ...bill,
      vendor: vendor ? { name: vendor.name, gstin: vendor.gstin, phone: vendor.phone, email: vendor.email, address: vendor.address } : null,
      balance: fromPaise(toPaise(bill.total) - toPaise(bill.paid)),
      postMonth: monthOf(bill.billDate),
      entryNo: entryOf.get(String(bill.entryId))?.entryNo ?? null,
      lines: bill.lines.map((l) => ({ ...l, accountName: byCode.get(l.account)?.name || '' })),
      payments: (bill.payments || []).map((p) => ({
        ...p,
        payee: p.payee || vendor?.name || '',
        methodLabel: PAY_METHODS[p.method] || p.method,
        postMonth: p.postMonth || monthOf(p.date),
        entryNo: entryOf.get(String(p.entryId))?.entryNo ?? null,
        reconciledIn: p.entryId ? reconciledIn(posted, p.entryId) : ''
      }))
    };
  },

  /** Cancels a payment entered by mistake: the entry is reversed and the bill is owed again. */
  async voidPayment(billId, paymentId, { reason, date } = {}, who = null) {
    if (!validId(billId) || !validId(paymentId)) throw httpError('Invalid payment.');
    const why = needReason(reason);
    const bill = await Bill.findById(billId).lean();
    const payment = bill?.payments?.find((p) => String(p._id) === String(paymentId));
    if (!payment) throw httpError('Payment not found.', 404);
    if (payment.voidedAt) throw httpError('This payment is already voided.', 409);
    const entry = payment.entryId ? await JournalEntry.findOne({ _id: payment.entryId, deletedAt: null }).lean() : null;
    if (!entry) throw httpError('The journal entry for this payment was not found.', 409);
    const lock = reconciledIn(await BankReconciliation.find({ status: 'posted' }).lean(), entry._id);
    if (lock) throw httpError(`This payment is reconciled in ${lock}, so it cannot be voided. Unpost that reconciliation from the Toolbox first.`, 409);
    const today = new Date(new Date().toISOString().slice(0, 10));
    const when = parseDate(date, new Date(entry.date) > today ? new Date(entry.date) : today);
    if (when < startOfDay(entry.date)) throw httpError('The void date cannot be before the payment.');

    const paid = fromPaise(Math.max(0, toPaise(bill.paid) - toPaise(payment.amount)));
    // Compare-and-swap on the amount paid, so a payment cannot be voided twice at once.
    const claimed = await Bill.findOneAndUpdate(
      { _id: bill._id, paid: bill.paid, 'payments._id': payment._id },
      { $set: { paid, status: paid ? 'partial' : 'open', 'payments.$.voidedAt': new Date(), 'payments.$.voidDate': when, 'payments.$.voidReason': why, 'payments.$.voidedByName': who?.name || '' } },
      { new: true }
    ).lean();
    if (!claimed) throw httpError('This bill was just changed by someone else. Refresh and try again.', 409);
    let reversal;
    try {
      reversal = await reverseEntry(entry._id, { reason: `void payment on ${bill.billNumber}, ${why}`, userId: who?.id, allowAuto: true, date: when, sourceKey: `billvoid:${payment._id}`, sourceRef: String(bill._id) });
    } catch (error) {
      await Bill.updateOne({ _id: bill._id, 'payments._id': payment._id }, { $set: { paid: bill.paid, status: bill.status, 'payments.$.voidedAt': null, 'payments.$.voidDate': null } });
      throw error;
    }
    await recordVoid(`#${entry.entryNo}`, `Payment on ${bill.billNumber}`, why, { amount: payment.amount, date: payment.date }, who);
    return { billNumber: bill.billNumber, entryNo: reversal.entryNo };
  },

  async voidBill(id, userId, { reason } = {}, who = null) {
    const why = who ? needReason(reason) : '';
    if (!validId(id)) throw httpError('Invalid bill id.');
    const bill = await Bill.findOneAndUpdate({ _id: id, status: 'open', paid: 0 }, { $set: { status: 'void' } }, { new: false }).lean();
    if (!bill) {
      const current = await Bill.findById(id).lean();
      if (!current) throw httpError('Bill not found.', 404);
      throw httpError('Only unpaid bills can be voided. Void its payments first.', 409);
    }
    try {
      if (bill.entryId) await reverseEntry(bill.entryId, { reason: `void ${bill.billNumber}`, userId, allowAuto: true });
      if (bill.poId) await PurchaseOrder.updateOne({ _id: bill.poId, status: 'billed' }, { $set: { status: 'received', billId: null } });
    } catch (error) {
      await Bill.updateOne({ _id: bill._id }, { $set: { status: 'open' } });
      throw error;
    }
    if (who) await recordVoid(bill.billNumber, `Vendor bill ${bill.billNumber}`, why, { amount: bill.total, date: bill.billDate }, who);
    return Bill.findById(id).lean();
  },

  // ── documents ──
  async listDocuments({ kind, linkedType, linkedId, q } = {}) {
    const query = { kind: { $ne: 'payslip' } }; // payslips are shown only through Payroll
    if (kind && kind !== 'all') query.kind = kind === 'payslip' ? 'none' : kind;
    if (linkedType) query.linkedType = linkedType;
    if (linkedId) query.linkedId = String(linkedId);
    let rows = await FinanceDocument.find(query).sort({ createdAt: -1 }).limit(500).lean();
    const needle = String(q || '').trim().toLowerCase();
    if (needle) rows = rows.filter((d) => `${d.title} ${d.fileName}`.toLowerCase().includes(needle));
    return rows.map(({ storageKey: _key, ...rest }) => rest);
  },

  async uploadDocument(file, payload = {}, userId) {
    if (!file?.buffer?.length) throw httpError('Choose a file to upload.');
    if (!ALLOWED_UPLOAD_TYPES[file.mimetype]) throw httpError('Upload a PDF, JPG, PNG or WEBP file.');
    const kind = ['vendor_invoice', 'receipt', 'other'].includes(payload.kind) ? payload.kind : 'receipt';
    const linkedType = ['purchase_order', 'bill', 'journal', 'vendor'].includes(payload.linkedType) ? payload.linkedType : '';
    const doc = await saveDocument({
      buffer: file.buffer,
      mimeType: file.mimetype,
      fileName: file.originalname,
      kind,
      title: String(payload.title || '').trim().slice(0, 120) || file.originalname,
      linkedType,
      linkedId: linkedType ? String(payload.linkedId || '') : '',
      userId
    });
    const { storageKey: _key, ...rest } = doc.toObject();
    return rest;
  },

  async openDocument(id) {
    if (!validId(id)) throw httpError('Invalid document id.');
    const doc = await FinanceDocument.findById(id).lean();
    if (!doc || doc.kind === 'payslip') throw httpError('Document not found.', 404);
    try {
      return { doc, buffer: await readDocumentFile(doc) };
    } catch (error) {
      if (error?.statusCode) throw error;
      throw httpError('The file is missing from storage.', 410);
    }
  },

  // ── overview & integrity ──
  async overview() {
    await safeSync();
    const [accounts, bills, pos] = await Promise.all([
      accountingService.listAccounts(),
      Bill.find({ status: { $in: ['open', 'partial'] } }).select('total paid dueDate').lean(),
      PurchaseOrder.find({ status: { $in: ['draft', 'approved', 'received'] } }).select('status total').lean()
    ]);
    const bal = (code) => accounts.find((a) => a.code === code)?.balance || 0;
    const now = Date.now();
    const due = (b) => toPaise(b.total) - toPaise(b.paid);
    return {
      cash: bal(CODE.cash),
      bank: bal(CODE.bank),
      gateway: bal(CODE.gateway),
      inventory: bal(CODE.inventory),
      payable: bal(CODE.payable),
      gstPayable: fromPaise(GST_CODES.reduce((s, code) => s + toPaise(bal(code)), 0)),
      sales: bal(CODE.sales),
      refunds: -bal(CODE.refunds),
      openBills: bills.length,
      billsOwed: fromPaise(bills.reduce((s, b) => s + due(b), 0)),
      billsOverdue: fromPaise(bills.filter((b) => new Date(b.dueDate).getTime() < now).reduce((s, b) => s + due(b), 0)),
      openPurchaseOrders: pos.length
    };
  },

  /** Posts anything missing right now and says what it did. Errors are returned, not thrown. */
  async runSync() {
    try {
      return { ...(await syncSalesAndRefunds({ force: true })), error: '' };
    } catch (error) {
      return { sales: 0, refunds: 0, error: error?.message || 'Sync failed.' };
    }
  },

  /** Checks that the books agree with each other and with the payments table. */
  async health() {
    const sync = await accountingService.runSync();
    const { accounts, byCode } = await accountMap();
    const entries = await entriesBetween();
    const lines = flatten(entries);
    const tb = trialBalance(accounts, lines);

    const checks = [];
    const add = (key, title, ok, detail, action = '') => checks.push({ key, title, ok, detail, action });

    add(
      'sync',
      'Sales and refunds post to the ledger automatically',
      !sync.error,
      sync.error ? `Posting failed: ${sync.error}` : sync.sales + sync.refunds ? `Just posted ${sync.sales} missing sale(s) and ${sync.refunds} missing refund(s).` : 'Nothing was missing.',
      sync.error ? 'post_missing' : ''
    );

    add('tb', 'Trial balance: total debits equal total credits', tb.balanced, tb.balanced ? `Both sides total ${tb.totalDebit}.` : `Out by ${tb.difference}. Look for a damaged entry.`);

    const unbalanced = entries.filter((e) => toPaise(e.lines.reduce((s, l) => s + l.debit, 0)) !== toPaise(e.lines.reduce((s, l) => s + l.credit, 0)));
    add('entries', 'Every journal entry balances on its own', unbalanced.length === 0, unbalanced.length ? `Entries ${unbalanced.map((e) => `#${e.entryNo}`).join(', ')} do not balance — reverse and repost them.` : `${entries.length} entries checked.`);

    const unknown = [...new Set(lines.filter((l) => !byCode.has(l.account)).map((l) => l.account))];
    add('accounts', 'Every posting uses a real account', unknown.length === 0, unknown.length ? `Unknown account codes: ${unknown.join(', ')}.` : 'All accounts exist.');

    const [payments, billsAll] = await Promise.all([
      Payment.find({ status: 'captured' }).select('_id amount refundStatus refundAmount').lean(),
      Bill.find({ status: { $ne: 'void' } }).select('total paid status').lean()
    ]);
    const keys = new Set(entries.filter((e) => e.sourceKey).map((e) => e.sourceKey));
    // Sales and refunds deleted on purpose in the toolbox are not "missing" and are left out of the tallies.
    const removed = new Set((await JournalEntry.find({ deletedAt: { $ne: null } }).lean()).map((e) => e.sourceKey));
    const sold = payments.filter((p) => !removed.has(`sale:${p._id}`));
    const refunded = payments.filter((p) => p.refundStatus === 'processed' && !removed.has(`refund:${p._id}`));
    const missingSales = sold.filter((p) => Number(p.amount) > 0 && !keys.has(`sale:${p._id}`));
    const missingRefunds = refunded.filter((p) => Number(p.refundAmount) > 0 && !keys.has(`refund:${p._id}`));
    const missing = missingSales.length + missingRefunds.length;
    add('missing', 'Every captured payment and refund is in the ledger', missing === 0, missing ? `${missingSales.length} sale(s) and ${missingRefunds.length} refund(s) are missing from the ledger.` : `${payments.length} payments checked.`, missing ? 'post_missing' : '');

    const totals = totalsByAccount(lines);
    const t = (code) => totals.get(code) || { debit: 0, credit: 0 };
    const salesPaise = sold.reduce((s, p) => s + toPaise(p.amount), 0);
    const refundPaise = refunded.reduce((s, p) => s + toPaise(p.refundAmount), 0);
    // Manual entries on these accounts are legitimate, so compare only the auto-posted part.
    const autoSum = (type, account, side) =>
      entries.filter((e) => e.sourceType === type).reduce((s, e) => s + e.lines.filter((l) => l.account === account).reduce((a, l) => a + toPaise(l[side]), 0), 0);
    // Money received = sales before GST plus the GST booked on them.
    const ledgerSales = [CODE.sales, ...GST_CODES].reduce((s, code) => s + autoSum('sale', code, 'credit'), 0);
    const ledgerRefunds = [CODE.refunds, ...GST_CODES].reduce((s, code) => s + autoSum('refund', code, 'debit'), 0);
    add('sales_tally', 'Sales in the ledger match payments received', ledgerSales === salesPaise, ledgerSales === salesPaise ? `Both ${fromPaise(salesPaise)}.` : `Ledger ${fromPaise(ledgerSales)} vs payments ${fromPaise(salesPaise)}.`, ledgerSales === salesPaise ? '' : 'post_missing');
    add('refunds_tally', 'Refunds in the ledger match refunds sent', ledgerRefunds === refundPaise, ledgerRefunds === refundPaise ? `Both ${fromPaise(refundPaise)}.` : `Ledger ${fromPaise(ledgerRefunds)} vs refunds ${fromPaise(refundPaise)}.`, ledgerRefunds === refundPaise ? '' : 'post_missing');

    const apPaise = naturalBalance('liability', t(CODE.payable).debit, t(CODE.payable).credit);
    const billsOwed = billsAll.reduce((s, b) => s + toPaise(b.total) - toPaise(b.paid), 0);
    add('ap_tally', 'Accounts Payable equals unpaid vendor bills', apPaise === billsOwed, apPaise === billsOwed ? `Both ${fromPaise(apPaise)}.` : `Ledger shows ${fromPaise(apPaise)} but bills owe ${fromPaise(billsOwed)}. A manual entry on Accounts Payable is the usual cause — reverse it or correct the bill.`);

    const gatewayBalance = naturalBalance('asset', t(CODE.gateway).debit, t(CODE.gateway).credit);
    add('gateway', 'Razorpay clearing is not negative', gatewayBalance >= 0, gatewayBalance >= 0 ? `Gateway holds ${fromPaise(gatewayBalance)} awaiting settlement.` : `Negative by ${fromPaise(-gatewayBalance)} — refunds exceed money received. Check the refund amounts.`);

    return { ok: checks.every((c) => c.ok), checks, sync };
  }
};

export default accountingService;
