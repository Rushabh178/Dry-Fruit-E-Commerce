// Bank reconciliation: match the ledger's bank account against the bank statement, then post and keep the result.
// One draft per account at a time. Posting is blocked until the difference is 0.00, journals the book items
// (bank fees, interest). A posted reconciliation cannot be modified (only unposted, from the toolbox), but its
// figures and report are always read from the books as they are now, so later corrections show up in it.
import mongoose from 'mongoose';
import accountingService, { loadBrand, nextSeq, postEntry, syncSalesAndRefunds, withReferences } from './accounting.service.js';
import { BankReconciliation, JournalEntry } from './accounting.models.js';
import { buildPdf, tableFor } from './reports.output.js';
import { accountLines, reconcile } from './reconcile.math.js';
import { CASH_CODES, fromPaise, round2 } from './ledger.math.js';

const httpError = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (v) => Boolean(v) && mongoose.Types.ObjectId.isValid(String(v));
const text = (v, max) => String(v ?? '').trim().slice(0, max);

function parseDay(value, label) {
  if (!value) throw httpError(`Choose the ${label}.`);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw httpError(`The ${label} is not a valid date.`);
  return d;
}
const endOfDay = (d) => {
  const e = new Date(d);
  e.setUTCHours(23, 59, 59, 999);
  return e;
};

async function bankAccounts() {
  const all = await accountingService.listAccounts();
  return all.filter((a) => CASH_CODES.includes(a.code));
}

/** Order in which reconciliations of an account were made. */
const cameBefore = (a, b) => (new Date(a.closingDate) - new Date(b.closingDate) || new Date(a.postedAt) - new Date(b.postedAt) || a.number.localeCompare(b.number)) < 0;

/**
 * Postings on the account up to the closing day, minus the ones earlier reconciliations already settled.
 * For a posted reconciliation pass it as `asOf`, so lines that only a later one cleared still show as outstanding.
 * `without` leaves out the entries that posting created for its own book items.
 */
async function openLines(account, closingDate, { asOf = null, without = [] } = {}) {
  // Pick up payments and refunds made since the ledger was last read; a posting problem is reported by Health.
  await syncSalesAndRefunds().catch((error) => console.error('Ledger sync failed:', error?.message));
  const skip = new Set(without.filter(Boolean).map(String));
  const entries = (await JournalEntry.find({ 'lines.account': account, deletedAt: null }).sort({ date: 1, entryNo: 1 }).lean()).filter((e) => !skip.has(String(e._id)));
  const all = accountLines(entries, account, endOfDay(closingDate));
  const posted = await BankReconciliation.find({ account, status: 'posted' }).lean();
  const settled = new Set(posted.filter((r) => !asOf || cameBefore(r, asOf)).flatMap((r) => r.cleared || []));
  const later = accountLines(entries, account, null).length - all.length;
  return { lines: await withReferences(all.filter((l) => !settled.has(l.key))), glPaise: all.reduce((s, l) => s + l.paise, 0), later };
}

const shape = (l) => ({ key: l.key, entryNo: l.entryNo, date: l.date, memo: l.memo, reference: l.reference || '', party: l.party || '', type: l.type, amount: fromPaise(l.paise) });

function figures(rec, { lines, glPaise }) {
  const cleared = new Set(rec.cleared || []);
  return reconcile({ lines, glPaise, cleared, statementBalance: rec.statementBalance, bankItems: rec.bankItems || [], bookItems: rec.bookItems || [] });
}

const headerOf = (r) => ({
  _id: String(r._id),
  number: r.number,
  account: r.account,
  accountName: r.accountName,
  bankAccountNumber: r.bankAccountNumber || '',
  closingDate: r.closingDate,
  statementBalance: r.statementBalance,
  status: r.status === 'posting' ? 'draft' : r.status,
  notes: r.notes || '',
  postedAt: r.postedAt,
  createdAt: r.createdAt
});

/** The figures as they were posted, only when corrections to the books have changed them since. */
function changedSince(then, now) {
  const keys = ['glBalance', 'depositsInTransit', 'outstandingChecks', 'otherItems', 'difference'];
  return then && keys.some((k) => then[k] !== now[k]) ? then : null;
}

// ── reading ──────────────────────────────────────────────────────────────────
export async function overview() {
  const [accounts, recs] = await Promise.all([bankAccounts(), BankReconciliation.find({}).sort({ closingDate: -1, createdAt: -1 }).lean()]);
  return accounts.map((a) => {
    const mine = recs.filter((r) => r.account === a.code);
    const draft = mine.find((r) => r.status !== 'posted');
    const last = mine.find((r) => r.status === 'posted');
    return {
      code: a.code,
      name: a.name,
      balance: a.balance,
      draftId: draft ? String(draft._id) : null,
      draft: draft ? { closingDate: draft.closingDate, statementBalance: draft.statementBalance, bankAccountNumber: draft.bankAccountNumber || '' } : null,
      lastClosingDate: last?.closingDate || null,
      lastStatementBalance: last?.statementBalance ?? null,
      lastNumber: last?.number || null
    };
  });
}

export async function listReconciliations({ account } = {}) {
  const query = account ? { account: String(account) } : {};
  const rows = await BankReconciliation.find(query).sort({ closingDate: -1, createdAt: -1 }).lean();
  // Only the newest posted reconciliation of an account can be unposted, and only while none is in progress.
  const every = account ? rows : await BankReconciliation.find({}).sort({ closingDate: -1, createdAt: -1 }).lean();
  const newest = new Map();
  for (const r of every.filter((x) => x.status === 'posted').sort((a, b) => b.closingDate - a.closingDate || b.postedAt - a.postedAt)) {
    if (!newest.has(r.account)) newest.set(r.account, String(r._id));
  }
  const busy = new Set(every.filter((r) => r.status !== 'posted').map((r) => r.account));
  return rows.map((r) => ({
    ...headerOf(r),
    canUnpost: newest.get(r.account) === String(r._id) && !busy.has(r.account)
  }));
}

export async function getReconciliation(id) {
  if (!validId(id)) throw httpError('Invalid reconciliation id.');
  const rec = await BankReconciliation.findById(id).lean();
  if (!rec) throw httpError('Reconciliation not found.', 404);
  const posted = rec.status === 'posted';
  const data = await openLines(rec.account, rec.closingDate, posted ? { asOf: rec, without: (rec.bookItems || []).map((i) => i.entryId) } : {});
  const summary = figures(rec, data);
  const cleared = new Set(rec.cleared);
  return {
    ...headerOf(rec),
    summary,
    items: data.lines.map((l) => ({ ...shape(l), cleared: cleared.has(l.key) })),
    bankItems: rec.bankItems,
    bookItems: rec.bookItems,
    ...(posted ? { postedByName: rec.snapshot?.postedByName || '', postedFigures: changedSince(rec.snapshot?.summary, summary) } : { laterCount: data.later }),
    readOnly: posted
  };
}

// ── working on a draft ───────────────────────────────────────────────────────
export async function start({ account, closingDate, statementBalance, bankAccountNumber } = {}, userId = null) {
  const acct = (await bankAccounts()).find((a) => a.code === String(account));
  if (!acct) throw httpError('Choose a bank, cash or gateway account to reconcile.');
  const closing = parseDay(closingDate, 'statement closing date');
  const balance = Number(statementBalance);
  if (!Number.isFinite(balance)) throw httpError('Enter the balance shown on the bank statement.');
  const existing = await BankReconciliation.findOne({ openSlot: acct.code }).lean();
  if (existing) return getReconciliation(existing._id);
  const last = (await BankReconciliation.find({ account: acct.code, status: 'posted' }).sort({ closingDate: -1 }).lean())[0];
  if (last && closing < new Date(last.closingDate)) {
    throw httpError(`This account was already reconciled up to ${new Date(last.closingDate).toISOString().slice(0, 10)}. Choose a later closing date.`);
  }
  try {
    const created = await BankReconciliation.create({
      number: `REC-${String(await nextSeq('recon')).padStart(4, '0')}`,
      account: acct.code,
      accountName: acct.name,
      bankAccountNumber: text(bankAccountNumber, 40),
      closingDate: closing,
      statementBalance: round2(balance),
      openSlot: acct.code,
      createdBy: userId || null
    });
    return getReconciliation(created._id);
  } catch (error) {
    if (error?.code === 11000) {
      const draft = await BankReconciliation.findOne({ openSlot: acct.code }).lean();
      if (draft) return getReconciliation(draft._id);
    }
    throw error;
  }
}

function cleanItems(list, { book }, accounts) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const memo = text(raw?.memo, 200);
    const amount = round2(raw?.amount);
    if (!memo) throw httpError('Describe each adjustment.');
    if (!amount) throw httpError(`The amount for “${memo}” cannot be zero.`);
    const item = { _id: validId(raw?._id) ? new mongoose.Types.ObjectId(String(raw._id)) : new mongoose.Types.ObjectId(), memo, amount };
    if (book) {
      const offset = String(raw?.offsetAccount || '');
      const found = accounts.get(offset);
      if (!found || found.isActive === false) throw httpError(`Choose the account for “${memo}”.`);
      if (CASH_CODES.includes(offset)) throw httpError(`“${memo}” must go to an expense, income or other account, not to a bank or cash account.`);
      item.offsetAccount = offset;
      item.date = raw?.date ? parseDay(raw.date, 'date') : null;
    }
    out.push(item);
  }
  return out;
}

/** Saves what is on screen: statement figures, the ticked lines and the adjustments. */
export async function save(id, payload = {}) {
  if (!validId(id)) throw httpError('Invalid reconciliation id.');
  const rec = await BankReconciliation.findOne({ _id: id, status: 'draft' }).lean();
  if (!rec) throw httpError('This reconciliation is already posted or does not exist.', 409);
  // Closing day and statement balance can be corrected until the reconciliation is posted.
  const patch = {};
  if (payload.statementBalance !== undefined) {
    const balance = Number(payload.statementBalance);
    if (String(payload.statementBalance).trim() === '' || !Number.isFinite(balance)) throw httpError('Enter the balance shown on the bank statement.');
    patch.statementBalance = round2(balance);
  }
  if (payload.closingDate !== undefined) {
    const closing = parseDay(payload.closingDate, 'statement closing date');
    const last = (await BankReconciliation.find({ account: rec.account, status: 'posted' }).sort({ closingDate: -1 }).lean())[0];
    if (last && closing < new Date(last.closingDate)) throw httpError('The closing date cannot be before the last posted reconciliation.');
    patch.closingDate = closing;
  }
  if (payload.bankAccountNumber !== undefined) patch.bankAccountNumber = text(payload.bankAccountNumber, 40);
  if (payload.notes !== undefined) patch.notes = text(payload.notes, 300);
  if (payload.bankItems !== undefined) patch.bankItems = cleanItems(payload.bankItems, { book: false });
  if (payload.bookItems !== undefined) {
    const map = new Map((await accountingService.listAccounts()).map((a) => [a.code, a]));
    patch.bookItems = cleanItems(payload.bookItems, { book: true }, map);
  }
  const closing = patch.closingDate || rec.closingDate;
  if (payload.cleared !== undefined || patch.closingDate) {
    // Only lines that really are open on this account can be ticked.
    const valid = new Set((await openLines(rec.account, closing)).lines.map((l) => l.key));
    const wanted = payload.cleared !== undefined ? payload.cleared : rec.cleared;
    patch.cleared = [...new Set((Array.isArray(wanted) ? wanted : []).map(String).filter((k) => valid.has(k)))];
  }
  await BankReconciliation.updateOne({ _id: id, status: 'draft' }, { $set: patch });
  return getReconciliation(id);
}

export async function discard(id) {
  if (!validId(id)) throw httpError('Invalid reconciliation id.');
  const rec = await BankReconciliation.findOne({ _id: id, status: 'draft' }).lean();
  if (!rec) throw httpError('Only a reconciliation in progress can be discarded.', 409);
  await BankReconciliation.deleteOne({ _id: id, status: 'draft' });
  return { discarded: true };
}

// ── posting ──────────────────────────────────────────────────────────────────
export async function post(id, userId = null, userName = '') {
  if (!validId(id)) throw httpError('Invalid reconciliation id.');
  // Claim first so two people cannot post the same reconciliation at once.
  const claimed = await BankReconciliation.findOneAndUpdate({ _id: id, status: 'draft' }, { $set: { status: 'posting' } }, { new: true }).lean();
  if (!claimed) throw httpError('This reconciliation is already posted or does not exist.', 409);
  const release = () => BankReconciliation.updateOne({ _id: id, status: 'posting' }, { $set: { status: 'draft' } });
  try {
    const data = await openLines(claimed.account, claimed.closingDate);
    const summary = figures(claimed, data);
    if (!summary.balanced) {
      throw httpError(`The difference is ${summary.difference.toFixed(2)}. Tick the matching lines or add adjustments until it is 0.00, then post.`, 409);
    }
    // Book items become real journal entries: bank fees, interest and the like.
    const settled = [...claimed.cleared];
    const bookItems = [];
    for (const item of claimed.bookItems) {
      const amount = Math.abs(item.amount);
      const into = item.amount > 0; // money into the account
      const { entry } = await postEntry({
        date: item.date || claimed.closingDate,
        memo: `Bank reconciliation ${claimed.number}: ${item.memo}`,
        lines: into
          ? [{ account: claimed.account, debit: amount, credit: 0 }, { account: item.offsetAccount, debit: 0, credit: amount }]
          : [{ account: item.offsetAccount, debit: amount, credit: 0 }, { account: claimed.account, debit: 0, credit: amount }],
        sourceType: 'bank_recon',
        sourceKey: `bankrecon:${claimed._id}:${item._id}`,
        sourceRef: claimed.number,
        userId,
        books: 'auto'
      });
      settled.push(`${entry._id}:${into ? 0 : 1}`);
      bookItems.push({ ...item, entryId: entry._id });
    }

    const done = await BankReconciliation.findOneAndUpdate(
      { _id: id, status: 'posting' },
      {
        $set: {
          status: 'posted',
          cleared: settled,
          bookItems,
          snapshot: { summary, postedByName: text(userName, 80) },
          postedAt: new Date(),
          postedBy: userId || null
        },
        $unset: { openSlot: 1 }
      },
      { new: true }
    ).lean();
    return getReconciliation(done._id);
  } catch (error) {
    await release();
    throw error;
  }
}

// ── the report ────────────────────────────────────────────────────────
/** The report as rows, so the screen shows exactly what the PDF prints. */
export async function reportLayout(id) {
  const [rec, brand] = await Promise.all([getReconciliation(id), loadBrand()]);
  const { items, bankItems, bookItems, summary, readOnly, laterCount, ...head } = rec;
  return { ...head, company: brand.name, rows: tableFor('recon', rec).rows };
}

export async function reportFile(id) {
  const rec = await getReconciliation(id);
  const brand = await loadBrand();
  const buffer = await buildPdf([{ report: 'recon', data: rec }], brand, { generatedAt: new Date(), basis: 'accrual' });
  return { buffer, fileName: `bank-reconciliation-${rec.number}${rec.status === 'posted' ? '' : '-draft'}.pdf` };
}

export default { overview, listReconciliations, getReconciliation, start, save, discard, post, reportLayout, reportFile };
