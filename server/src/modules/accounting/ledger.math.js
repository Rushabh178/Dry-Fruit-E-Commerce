// Pure double-entry maths — no database. Everything is computed in whole paise so totals never drift.

export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'income', 'expense'];

export const toPaise = (value) => Math.round(Number(value || 0) * 100);
export const fromPaise = (paise) => Math.round(paise) / 100;
export const round2 = (value) => fromPaise(toPaise(value));

/** Debit-natured accounts grow with debits; the others grow with credits. */
export const isDebitNature = (type) => type === 'asset' || type === 'expense';

/** Which side an account normally carries: 'debit' for assets and expenses, 'credit' for the rest. */
export const normalOf = (type) => (isDebitNature(type) ? 'debit' : 'credit');
/** Which statement an account appears on: assets, liabilities and equity → balance sheet; income and expenses → income statement. */
export const reportOf = (type) => (['asset', 'liability', 'equity'].includes(type) ? 'balance_sheet' : 'income_statement');
export const NORMAL_BALANCES = ['debit', 'credit'];
export const REPORT_TYPES = ['balance_sheet', 'income_statement'];

/**
 * The five statement groups follow from three choices: which side the account normally carries, which report it
 * belongs on, and (for a credit-side balance-sheet account) whether it is a liability or equity.
 *   balance sheet + debit  → asset        income statement + credit → income
 *   balance sheet + credit → liability / equity        income statement + debit → expense
 */
export function typeFrom({ normalBalance, reportType, group }) {
  const fail = (message) => {
    throw Object.assign(new Error(message), { statusCode: 400 });
  };
  if (!NORMAL_BALANCES.includes(normalBalance)) fail('Choose whether the account normally carries a debit or a credit balance.');
  if (!REPORT_TYPES.includes(reportType)) fail('Choose whether the account belongs on the balance sheet or the income statement.');
  if (reportType === 'balance_sheet') return normalBalance === 'debit' ? 'asset' : group === 'equity' ? 'equity' : 'liability';
  return normalBalance === 'credit' ? 'income' : 'expense';
}

/** Natural balance in paise: assets/expenses = debit − credit, everything else = credit − debit. */
export function naturalBalance(type, debitPaise, creditPaise) {
  return isDebitNature(type) ? debitPaise - creditPaise : creditPaise - debitPaise;
}

/**
 * Validates the lines of a journal entry. Returns { lines, total } or throws a 400 Error.
 * Rules: at least two lines, each line is a debit XOR a credit, amounts positive, debits === credits.
 */
export function validateLines(rawLines, knownCodes) {
  const fail = (message) => {
    throw Object.assign(new Error(message), { statusCode: 400 });
  };
  if (!Array.isArray(rawLines) || rawLines.length < 2) fail('A journal entry needs at least two lines.');
  let debit = 0;
  let credit = 0;
  const lines = rawLines.map((line, index) => {
    const code = String(line?.account || '').trim();
    if (!code) fail(`Line ${index + 1}: choose an account.`);
    if (knownCodes && !knownCodes.has(code)) fail(`Line ${index + 1}: account ${code} does not exist.`);
    const d = toPaise(line.debit);
    const c = toPaise(line.credit);
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) fail(`Line ${index + 1}: amounts cannot be negative.`);
    if (d > 0 && c > 0) fail(`Line ${index + 1}: a line is either a debit or a credit, not both.`);
    if (d === 0 && c === 0) fail(`Line ${index + 1}: enter a debit or a credit amount.`);
    debit += d;
    credit += c;
    return { account: code, debit: fromPaise(d), credit: fromPaise(c), note: String(line.note || '').trim().slice(0, 200) };
  });
  if (debit !== credit) {
    fail(`Debits (${fromPaise(debit)}) and credits (${fromPaise(credit)}) must be equal. Difference: ${fromPaise(Math.abs(debit - credit))}.`);
  }
  return { lines, total: fromPaise(debit) };
}

/** Sum of debits/credits per account code from flat lines [{account, debit, credit}]. */
export function totalsByAccount(lines) {
  const map = new Map();
  for (const line of lines) {
    const row = map.get(line.account) || { debit: 0, credit: 0 };
    row.debit += toPaise(line.debit);
    row.credit += toPaise(line.credit);
    map.set(line.account, row);
  }
  return map;
}

/**
 * Trial balance: every account with its net debit or credit; the two columns must be equal.
 * `lines` are the postings in the period; `before` (optional) are the postings earlier than the period, which make
 * the opening balance. debit/credit = the closing position, so a report with no `before` works exactly as it always did.
 */
export function trialBalance(accounts, lines, before = []) {
  const move = totalsByAccount(lines);
  const prior = totalsByAccount(before);
  const split = (net) => [net > 0 ? net : 0, net < 0 ? -net : 0];
  const sums = { openDr: 0, openCr: 0, perDr: 0, perCr: 0, debit: 0, credit: 0 };
  const rows = [];
  const add = (code, name, type) => {
    const m = move.get(code) || { debit: 0, credit: 0 };
    const p = prior.get(code) || { debit: 0, credit: 0 };
    if (!m.debit && !m.credit && !p.debit && !p.credit) return;
    const [openDr, openCr] = split(p.debit - p.credit);
    const [debit, credit] = split(p.debit - p.credit + m.debit - m.credit);
    sums.openDr += openDr;
    sums.openCr += openCr;
    sums.perDr += m.debit;
    sums.perCr += m.credit;
    sums.debit += debit;
    sums.credit += credit;
    rows.push({
      code,
      name,
      type,
      // one signed figure: debit balances positive, credit balances negative
      opening: fromPaise(openDr - openCr),
      closing: fromPaise(debit - credit),
      openingDebit: fromPaise(openDr),
      openingCredit: fromPaise(openCr),
      periodDebit: fromPaise(m.debit),
      periodCredit: fromPaise(m.credit),
      debit: fromPaise(debit),
      credit: fromPaise(credit)
    });
  };
  for (const account of accounts) add(account.code, account.name, account.type);
  // Lines on accounts that no longer exist must still count, or the report would hide the problem.
  const known = new Set(accounts.map((a) => a.code));
  for (const code of new Set([...move.keys(), ...prior.keys()])) if (!known.has(code)) add(code, '(unknown account)', 'unknown');
  return {
    rows,
    totalOpening: fromPaise(sums.openDr - sums.openCr),
    totalClosing: fromPaise(sums.debit - sums.credit),
    totalOpeningDebit: fromPaise(sums.openDr),
    totalOpeningCredit: fromPaise(sums.openCr),
    totalPeriodDebit: fromPaise(sums.perDr),
    totalPeriodCredit: fromPaise(sums.perCr),
    totalDebit: fromPaise(sums.debit),
    totalCredit: fromPaise(sums.credit),
    balanced: sums.debit === sums.credit,
    difference: fromPaise(Math.abs(sums.debit - sums.credit))
  };
}

function section(accounts, totals, type) {
  const items = [];
  let sum = 0;
  for (const account of accounts.filter((a) => a.type === type)) {
    const t = totals.get(account.code);
    if (!t) continue;
    const balance = naturalBalance(type, t.debit, t.credit);
    if (balance === 0) continue;
    sum += balance;
    items.push({ code: account.code, name: account.name, amount: fromPaise(balance) });
  }
  return { items, total: fromPaise(sum), paise: sum };
}

/** Profit & loss over the given lines (caller filters by date). */
export function profitAndLoss(accounts, lines) {
  const totals = totalsByAccount(lines);
  const income = section(accounts, totals, 'income');
  const expenses = section(accounts, totals, 'expense');
  return {
    income: { items: income.items, total: income.total },
    expenses: { items: expenses.items, total: expenses.total },
    netProfit: fromPaise(income.paise - expenses.paise)
  };
}

/**
 * Balance sheet as of a date (caller passes all lines up to that date).
 * Equity = owner accounts + profit earned to date. Assets must equal liabilities + equity.
 */
export function balanceSheet(accounts, lines) {
  const totals = totalsByAccount(lines);
  const assets = section(accounts, totals, 'asset');
  const liabilities = section(accounts, totals, 'liability');
  const equity = section(accounts, totals, 'equity');
  const income = section(accounts, totals, 'income');
  const expenses = section(accounts, totals, 'expense');
  const earnings = income.paise - expenses.paise;
  const equityTotal = equity.paise + earnings;
  return {
    assets: { items: assets.items, total: assets.total },
    liabilities: { items: liabilities.items, total: liabilities.total },
    equity: {
      items: [...equity.items, { code: '', name: 'Profit earned to date', amount: fromPaise(earnings) }],
      total: fromPaise(equityTotal)
    },
    totalLiabilitiesAndEquity: fromPaise(liabilities.paise + equityTotal),
    balanced: assets.paise === liabilities.paise + equityTotal,
    difference: fromPaise(Math.abs(assets.paise - (liabilities.paise + equityTotal)))
  };
}

/**
 * T-account for one account: opening balance, each posting with a running balance, and closing balance.
 * `before` are lines earlier than the range (they make the opening balance), `within` are the lines to list.
 * Both arrays hold { date, entryNo, memo, debit, credit, entryId } sorted oldest first.
 */
export function accountLedger(type, before, within) {
  let opening = 0;
  for (const l of before) opening += naturalBalance(type, toPaise(l.debit), toPaise(l.credit));
  let running = opening;
  let debitTotal = 0;
  let creditTotal = 0;
  const rows = within.map((l) => {
    const d = toPaise(l.debit);
    const c = toPaise(l.credit);
    running += naturalBalance(type, d, c);
    debitTotal += d;
    creditTotal += c;
    return { ...l, debit: fromPaise(d), credit: fromPaise(c), balance: fromPaise(running) };
  });
  return {
    opening: fromPaise(opening),
    rows,
    totalDebit: fromPaise(debitTotal),
    totalCredit: fromPaise(creditTotal),
    closing: fromPaise(running)
  };
}

function mergeOpening(current, previous) {
  const key = (i) => `${i.code}|${i.name}`;
  const was = new Map(previous.items.map((i) => [key(i), i.amount]));
  const seen = new Set();
  const items = current.items.map((i) => {
    seen.add(key(i));
    return { ...i, opening: was.get(key(i)) ?? 0 };
  });
  for (const i of previous.items) if (!seen.has(key(i))) items.push({ code: i.code, name: i.name, amount: 0, opening: i.amount });
  return { items, total: current.total, openingTotal: previous.total };
}

/** Balance sheet at the end of a period next to the same sheet at its start (the opening / brought-forward position). */
export function balanceSheetWithOpening(accounts, closingLines, openingLines) {
  const now = balanceSheet(accounts, closingLines);
  const then = balanceSheet(accounts, openingLines);
  return {
    ...now,
    assets: mergeOpening(now.assets, then.assets),
    liabilities: mergeOpening(now.liabilities, then.liabilities),
    equity: mergeOpening(now.equity, then.equity),
    openingTotalLiabilitiesAndEquity: then.totalLiabilitiesAndEquity,
    hasOpening: true
  };
}

/**
 * The general ledger for every account that has a balance brought forward or any posting in the period:
 * [{ code, name, type, opening, rows, totalDebit, totalCredit, closing }]. Lines are { account, date, entryNo, memo, debit, credit }.
 */
export function generalLedger(accounts, before, within) {
  const group = (lines) => {
    const map = new Map();
    for (const l of lines) {
      if (!map.has(l.account)) map.set(l.account, []);
      map.get(l.account).push(l);
    }
    return map;
  };
  const prior = group(before);
  const during = group(within);
  const out = [];
  for (const a of accounts) {
    const ledger = accountLedger(a.type, prior.get(a.code) || [], during.get(a.code) || []);
    if (!ledger.rows.length && ledger.opening === 0) continue;
    // Report sign, as in the trial balance: debit balances positive, credit balances negative.
    const signed = (v) => fromPaise((isDebitNature(a.type) ? 1 : -1) * toPaise(v));
    out.push({
      code: a.code,
      name: a.name,
      type: a.type,
      ...ledger,
      beginning: signed(ledger.opening),
      ending: signed(ledger.closing),
      rows: ledger.rows.map((r) => ({ ...r, running: signed(r.balance) }))
    });
  }
  return out;
}

/** Grand totals of a general ledger report (the output of generalLedger). */
export function ledgerTotals(list) {
  const sum = (key) => fromPaise(list.reduce((s, a) => s + toPaise(a[key]), 0));
  return { beginning: sum('beginning'), debit: sum('totalDebit'), credit: sum('totalCredit'), ending: sum('ending') };
}

/** Ageing of unpaid bills as of `now`. Buckets by days past due. */
export function payablesAging(bills, now = new Date()) {
  const buckets = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
  const rows = [];
  for (const bill of bills) {
    const due = toPaise(bill.total) - toPaise(bill.paid);
    if (due <= 0 || bill.status === 'void') continue;
    const days = Math.floor((now.getTime() - new Date(bill.dueDate).getTime()) / 86400000);
    const key = days <= 0 ? 'current' : days <= 30 ? 'd1_30' : days <= 60 ? 'd31_60' : days <= 90 ? 'd61_90' : 'd90plus';
    buckets[key] += due;
    rows.push({ ...bill, balance: fromPaise(due), daysOverdue: Math.max(0, days), bucket: key });
  }
  const out = Object.fromEntries(Object.entries(buckets).map(([k, v]) => [k, fromPaise(v)]));
  return { buckets: out, total: fromPaise(Object.values(buckets).reduce((s, v) => s + v, 0)), rows };
}

/** The accrual book is the whole journal except entries meant for the cash book only. */
export const toAccrualBasis = (entries) => entries.filter((e) => e.books !== 'cash');

// ── Cash basis ───────────────────────────────────────────────────────────────
/** Accounts that hold money (cash in hand, bank, money the gateway is holding for us). */
export const CASH_CODES = ['1000', '1010', '1100'];
/** Salaries payable and statutory dues payable. On the cash book they are not liabilities: paying them is the expense. */
export const WAGE_LIABILITIES = ['2100', '2110'];
export const WAGE_EXPENSE = '5300';

/**
 * Turns accrual journal entries into the cash-basis book. Income and expenses count only when money moves:
 *  - entries that never touch a cash account (vendor bills, their voids, accrual adjustments) are left out;
 *  - a vendor-bill payment is re-posted against the cost accounts of the bill, in proportion to the payment,
 *    instead of against Accounts Payable;
 *  - paying salaries or the deductions held back from them is recorded against Salaries & Wages, not the payable accounts;
 *  - everything else that moved money (sales, refunds, capital, manual cash entries) is kept as it is.
 * `billByPayment` maps a bill-payment id to its bill ({ total, lines: [{ account, quantity, unitCost }] }).
 */
export function toCashBasis(entries, billByPayment = new Map()) {
  const out = [];
  for (const entry of entries) {
    // A person chose which book this entry belongs to: honour it exactly.
    if (entry.books === 'accrual') continue;
    if (entry.books === 'cash' || entry.books === 'both') {
      out.push(entry);
      continue;
    }
    // A voided payment is the mirror image, so it takes the cost back out of the same accounts.
    const voided = entry.sourceType === 'reversal' && String(entry.sourceKey || '').startsWith('billvoid:');
    if (entry.sourceType === 'bill_payment' || voided) {
      const payId = String(entry.sourceKey || '').replace(/^bill(pay|void):/, '');
      const bill = billByPayment.get(payId);
      const [moneySide, billSide] = voided ? ['debit', 'credit'] : ['credit', 'debit'];
      const cashLines = entry.lines.filter((l) => toPaise(l[moneySide]) > 0 && CASH_CODES.includes(l.account));
      const pay = entry.lines.reduce((s, l) => s + toPaise(l[billSide]), 0);
      const weights = (bill?.lines || []).map((l) => ({ account: l.account, w: Math.round(Number(l.quantity) * Number(l.unitCost) * 100) }));
      const weightTotal = weights.reduce((s, w) => s + w.w, 0);
      if (bill && cashLines.length && weightTotal > 0 && pay > 0) {
        const split = new Map();
        let given = 0;
        weights.forEach((w, i) => {
          const part = i === weights.length - 1 ? pay - given : Math.round((pay * w.w) / weightTotal);
          given += part;
          split.set(w.account, (split.get(w.account) || 0) + part);
        });
        const costLines = [...split].filter(([, p]) => p > 0).map(([account, p]) => ({ account, debit: 0, credit: 0, [billSide]: fromPaise(p) }));
        out.push({ ...entry, lines: [...costLines, ...cashLines.map((l) => ({ account: l.account, debit: 0, credit: 0, [moneySide]: l[moneySide] }))] });
        continue;
      }
    }
    if (entry.lines.some((l) => CASH_CODES.includes(l.account))) {
      const wages = entry.lines.some((l) => WAGE_LIABILITIES.includes(l.account));
      out.push(wages ? { ...entry, lines: entry.lines.map((l) => (WAGE_LIABILITIES.includes(l.account) ? { ...l, account: WAGE_EXPENSE } : l)) } : entry);
    }
  }
  return out;
}
