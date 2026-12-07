// Bank reconciliation arithmetic (pure, whole paise). The screen mirrors Yardi Voyager:
//
//   G/L balance                                  what the ledger says the account holds at the closing day
//   +/- Book reconciling items                   bank fees, interest… the bank knows about and the books do not yet
//   = Reconciled G/L balance
//
//   Balance per bank statement                   typed in from the statement
//   + Deposits in transit                        deposits in the ledger that are not ticked (not on the statement yet)
//   - Outstanding checks                         payments in the ledger that are not ticked
//   +/- Other items                              journal adjustments that are not ticked
//   +/- Bank reconciling items                   errors on the bank's side
//   = Reconciled statement balance
//
//   Difference = Reconciled statement balance - Reconciled G/L balance      (post only when it is 0.00)
import { fromPaise, toPaise } from './ledger.math.js';

export const ITEM_TYPES = ['deposit', 'check', 'other'];

/** Journal entries typed by a person are "other items" (JE adjustments); everything else is a deposit or a check by direction. */
export function itemType(entry, signedPaise) {
  if (['manual', 'opening', 'reversal'].includes(entry.sourceType)) return 'other';
  return signedPaise >= 0 ? 'deposit' : 'check';
}

export const lineKey = (entry, index) => `${entry._id}:${index}`;

/** Every posting on the account up to the end of the closing day, as one signed amount each (debit +, credit −). */
export function accountLines(entries, account, endOfClosingDay) {
  const out = [];
  for (const entry of entries) {
    if (endOfClosingDay && new Date(entry.date) > endOfClosingDay) continue;
    (entry.lines || []).forEach((l, index) => {
      if (l.account !== account) return;
      const paise = toPaise(l.debit) - toPaise(l.credit);
      if (!paise) return;
      out.push({
        key: lineKey(entry, index),
        entryId: String(entry._id),
        entryNo: entry.entryNo,
        date: entry.date,
        memo: entry.memo,
        sourceType: entry.sourceType,
        sourceRef: entry.sourceRef,
        sourceKey: entry.sourceKey,
        paise,
        type: itemType(entry, paise)
      });
    });
  }
  return out;
}

// -0 would print as "-0" on screen
const n = (paise) => fromPaise(paise) || 0;
const sum = (rows) => rows.reduce((s, r) => s + r.paise, 0);

/**
 * @param lines          accountLines() of the account, already minus lines settled by earlier reconciliations
 * @param glPaise        balance of the account at the closing day, settled lines included
 * @param cleared        Set of line keys ticked on screen
 * @param statementBalance, bankItems, bookItems  as typed on the screen (bank / book items carry a signed `amount`)
 */
export function reconcile({ lines, glPaise, cleared = new Set(), statementBalance = 0, bankItems = [], bookItems = [] }) {
  const ticked = lines.filter((l) => cleared.has(l.key));
  const open = lines.filter((l) => !cleared.has(l.key));
  const part = (rows, type) => rows.filter((r) => r.type === type);

  const bankPaise = bankItems.reduce((s, i) => s + toPaise(i.amount), 0);
  const bookPaise = bookItems.reduce((s, i) => s + toPaise(i.amount), 0);
  const transit = sum(part(open, 'deposit'));
  const outstanding = -sum(part(open, 'check')); // shown as a positive amount, taken away
  const otherOpen = sum(part(open, 'other'));

  const reconciledGL = glPaise + bookPaise;
  const reconciledStatement = toPaise(statementBalance) + transit - outstanding + otherOpen + bankPaise;
  const difference = reconciledStatement - reconciledGL;

  return {
    glBalance: n(glPaise),
    bookItemsTotal: n(bookPaise),
    reconciledGL: n(reconciledGL),
    statementBalance: n(toPaise(statementBalance)),
    depositsInTransit: n(transit),
    outstandingChecks: n(outstanding),
    otherItems: n(otherOpen),
    bankItemsTotal: n(bankPaise),
    reconciledStatement: n(reconciledStatement),
    difference: n(difference),
    balanced: difference === 0,
    // the right-hand "Item totals" box: what has been ticked so far
    totals: {
      deposits: n(sum(part(ticked, 'deposit'))),
      checks: n(-sum(part(ticked, 'check'))),
      other: n(sum(part(ticked, 'other'))),
      bank: n(bankPaise),
      book: n(bookPaise)
    },
    counts: { ticked: ticked.length, open: open.length }
  };
}
