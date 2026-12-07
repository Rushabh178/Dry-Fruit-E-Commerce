// Turns report data into downloadable files: CSV (opens in Excel) and PDF with the company letterhead.
import { header, render } from './documents.js';
import { ledgerTotals } from './ledger.math.js';

const SHORT_TYPE = {
  sale: 'Invoice', refund: 'Refund', bill: 'Bill', bill_payment: 'Payment', manual: 'Journal', opening: 'Opening',
  reversal: 'Reversal', payroll: 'Payroll', salary_payment: 'Salary', statutory_payment: 'Statutory', bank_recon: 'Bank adj.', gateway_transfer: 'To bank'
};

export const REPORTS = {
  trial: 'Trial balance',
  balance: 'Balance sheet',
  pl: 'Profit & loss',
  ledger: 'General ledger',
  recon: 'Bank reconciliation',
  aging: 'Payables ageing'
};

const BASIS_LABEL = { accrual: 'Accrual basis', cash: 'Cash basis' };
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
// Negative amounts print in brackets, the accounting way.
const money = (v) => {
  const n = Number(v || 0);
  const text = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return n < 0 ? `(${text})` : text;
};

/** Plain description of what a report covers, used in headings. */
function periodText(report, meta, data = {}) {
  if (report === 'aging') return `As of ${day(meta.generatedAt)}`;
  if (report === 'recon') {
    const status = data.status === 'posted' ? `posted ${day(data.postedAt)}${data.postedByName ? ` by ${data.postedByName}` : ''}` : 'DRAFT, not posted';
    return `${data.number} · G/L ${data.account} ${data.accountName}${data.bankAccountNumber ? ` · A/c ${data.bankAccountNumber}` : ''} · closing ${day(data.closingDate)} · ${status}`;
  }
  if (report === 'pl' || report === 'ledger') return `${meta.from ? day(meta.from) : 'Beginning'} to ${meta.to ? day(meta.to) : day(meta.generatedAt)}`;
  const end = meta.asOf ? day(meta.asOf) : day(meta.generatedAt);
  // With a start date the sheet also carries the opening (brought-forward) position.
  return meta.from ? `${day(meta.from)} to ${end} · opening and closing` : `As of ${end}`;
}

/**
 * Bank reconciliation report, laid out the way accountants expect it: bank side, ledger side, difference, then
 * everything that cleared. `wide` rows are a label with its figure, `head` rows are column headings.
 */
function reconTable(data) {
  const s = data.summary || {};
  const closing = day(data.closingDate);
  const note = (i) => [i.party, i.memo, i.reference && !String(i.memo).includes(i.reference) ? i.reference : ''].filter(Boolean).join(' · ');
  const wide = (label, value = '', extra = {}) => ({ c: [label, '', '', value, ''], b: true, wide: true, ...extra });
  const heading = (label) => ({ c: [label, '', '', '', ''], b: true, span: true, gap: true });
  const items = data.items || [];
  const of = (type, cleared) => items.filter((i) => i.type === type && Boolean(i.cleared) === cleared);
  // checks are listed as positive amounts; journal items keep their sign
  const value = (type, i) => (type === 'other' ? i.amount : Math.abs(i.amount));
  const total = (type, list) => list.reduce((sum, i) => sum + Math.round(value(type, i) * 100), 0) / 100;

  const open = (label, type, columns, figure, totalLabel) => {
    const list = of(type, false);
    if (!list.length) return [wide(totalLabel, figure, { gap: true })];
    return [
      heading(label),
      { c: columns, head: true },
      ...list.map((i) => ({ c: [day(i.date), `#${i.entryNo}`, note(i), value(type, i), ''] })),
      wide(totalLabel, figure)
    ];
  };
  const adjustments = (label, list, figure) => [
    ...(list?.length
      ? [heading(label), { c: ['Date', '', 'Notes', 'Amount', ''], head: true }, ...list.map((i) => ({ c: [day(i.date), '', i.memo, i.amount, ''] }))]
      : []),
    wide(`Plus/Minus: ${label}`, figure, list?.length ? {} : { gap: true })
  ];
  const cleared = (label, type) => {
    const list = of(type, true);
    if (!list.length) return [];
    return [
      heading(label),
      { c: ['Date', 'Tran #', 'Notes', 'Amount', 'Date cleared'], head: true },
      ...list.map((i) => ({ c: [day(i.date), `#${i.entryNo}`, note(i), value(type, i), closing] })),
      wide(`Total ${label}`, total(type, list))
    ];
  };
  const clearedRows = [...cleared('Cleared Checks', 'check'), ...cleared('Cleared Deposits', 'deposit'), ...cleared('Cleared Other Items', 'other')];

  return {
    title: 'Bank Reconciliation Report',
    size: 8.5,
    noHead: true,
    cols: [{ label: 'Date', w: 62 }, { label: 'Number', w: 40 }, { label: 'Description', w: 240 }, { label: 'Amount', w: 83, num: true }, { label: 'Date cleared', w: 70, num: true }],
    rows: [
      wide(`Balance Per Bank Statement as of ${closing}`, s.statementBalance),
      ...open('Deposits in Transit', 'deposit', ['Date', 'Tran #', 'Notes', 'Amount', ''], s.depositsInTransit, 'Plus: Deposits in Transit'),
      ...open('Outstanding Checks', 'check', ['Check date', 'Number', 'Payee', 'Amount', ''], s.outstandingChecks, 'Less: Outstanding Checks'),
      ...open('Other Outstanding Items', 'other', ['Date', 'Tran #', 'Notes', 'Amount', ''], s.otherItems, 'Plus/Minus: Other Items'),
      ...adjustments('Bank Reconciling Items', data.bankItems, s.bankItemsTotal),
      wide('Reconciled Bank Balance', s.reconciledStatement, { rule: true }),
      wide(`Balance per GL as of ${closing}`, s.glBalance, { gap: true }),
      ...adjustments('Book Reconciling Items', data.bookItems, s.bookItemsTotal),
      wide('Reconciled Balance Per G/L', s.reconciledGL, { rule: true }),
      wide('Difference (Reconciled Bank Balance and Reconciled Balance Per G/L)', s.difference, { gap: true, rule: true }),
      ...(clearedRows.length ? [heading('Cleared Items:'), ...clearedRows] : [])
    ],
    note: `${data.notes ? `Note: ${data.notes}  ` : ''}${data.postedFigures ? `The books changed after posting. G/L balance when posted: ${Number(data.postedFigures.glBalance).toFixed(2)}.  ` : ''}${s.balanced ? 'Reconciled: statement and ledger agree.' : `OUT OF BALANCE: ${data.status === 'posted' ? 'the books changed after posting.' : 'this reconciliation has not been posted.'}`}`
  };
}

/**
 * One report as a table: { title, cols: [{ label, w, num }], rows: [{ c: [...], b? }], note }.
 * `b` marks a total row. Numbers stay numbers so CSV keeps them numeric.
 */
export function tableFor(report, data) {
  if (report === 'recon') return reconTable(data);
  if (report === 'trial') {
    return {
      title: REPORTS.trial,
      cols: [
        { label: 'Code', w: 40 },
        { label: 'Account', w: 175 },
        { label: 'Beginning balance', w: 80, num: true },
        { label: 'Debit', w: 60, num: true },
        { label: 'Credit', w: 60, num: true },
        { label: 'Ending balance', w: 80, num: true }
      ],
      rows: [
        ...data.rows.map((r) => ({ c: [r.code, r.name, r.opening, r.periodDebit || '', r.periodCredit || '', r.closing] })),
        { c: ['', 'Total', data.totalOpening, data.totalPeriodDebit, data.totalPeriodCredit, data.totalClosing], b: true }
      ],
      note: `${data.balanced ? 'Debits and credits are equal.' : `OUT OF BALANCE by ${money(data.difference)}.`} Debit balances are positive; credit balances are in brackets (negative in CSV).`
    };
  }
  if (report === 'balance' && data.hasOpening) {
    const block = (label, part, totalLabel) => [
      { c: [label, '', '', ''], b: true },
      ...part.items.map((i) => ({ c: ['', `${i.code ? `${i.code} · ` : ''}${i.name}`, i.opening, i.amount] })),
      { c: ['', totalLabel, part.openingTotal, part.total], b: true }
    ];
    return {
      title: REPORTS.balance,
      cols: [{ label: 'Section', w: 90 }, { label: 'Account', w: 225 }, { label: 'Opening', w: 90, num: true }, { label: 'Closing', w: 90, num: true }],
      rows: [
        ...block('Assets', data.assets, 'Total assets'),
        ...block('Liabilities', data.liabilities, 'Total liabilities'),
        ...block('Equity', data.equity, 'Total equity'),
        { c: ['', 'Total liabilities + equity', data.openingTotalLiabilitiesAndEquity, data.totalLiabilitiesAndEquity], b: true }
      ],
      note: data.balanced ? 'Assets equal liabilities plus equity.' : `OUT OF BALANCE by ${money(data.difference)}.`
    };
  }
  if (report === 'ledger') {
    const totals = data.totals || ledgerTotals(data.accounts);
    const note = data.accounts.length ? 'Debit balances are positive; credit balances are in brackets (negative in CSV).' : 'No postings in this period.';
    if (data.view === 'concise') {
      return {
        title: `${REPORTS.ledger} (concise)`,
        cols: [{ label: 'Code', w: 40 }, { label: 'Account', w: 175 }, { label: 'Beginning balance', w: 80, num: true }, { label: 'Debit', w: 60, num: true }, { label: 'Credit', w: 60, num: true }, { label: 'Ending balance', w: 80, num: true }],
        rows: [
          ...data.accounts.map((a) => ({ c: [a.code, a.name, a.beginning, a.totalDebit || '', a.totalCredit || '', a.ending] })),
          { c: ['', 'Total', totals.beginning, totals.debit, totals.credit, totals.ending], b: true }
        ],
        note
      };
    }
    const rows = [];
    for (const a of data.accounts) {
      rows.push({ c: [`${a.code} · ${a.name}`, '', '', '', '', '', ''], b: true, span: true });
      rows.push({ c: ['', '', '', 'Beginning balance', '', '', a.beginning], i: true });
      for (const r of a.rows) rows.push({ c: [day(r.date), `#${r.entryNo}`, `${SHORT_TYPE[r.sourceType] || r.sourceType || ''} ${r.reference || ''}`.trim(), r.memo, r.debit || '', r.credit || '', r.running] });
      rows.push({ c: ['', '', '', 'Total / ending balance', a.totalDebit, a.totalCredit, a.ending], b: true });
    }
    if (data.accounts.length) rows.push({ c: ['', '', '', 'Grand total', totals.debit, totals.credit, ''], b: true });
    return {
      title: `${REPORTS.ledger} (detail)`,
      size: 8,
      cols: [{ label: 'Date', w: 52 }, { label: 'Entry', w: 30 }, { label: 'Type / Ref', w: 100 }, { label: 'Description', w: 121 }, { label: 'Debit', w: 62, num: true }, { label: 'Credit', w: 62, num: true }, { label: 'Balance', w: 68, num: true }],
      rows,
      note
    };
  }
  if (report === 'balance') {
    const block = (label, part, totalLabel) => [
      { c: [label, '', ''], b: true },
      ...part.items.map((i) => ({ c: ['', `${i.code ? `${i.code} · ` : ''}${i.name}`, i.amount] })),
      { c: ['', totalLabel, part.total], b: true }
    ];
    return {
      title: REPORTS.balance,
      cols: [{ label: 'Section', w: 120 }, { label: 'Account', w: 285 }, { label: 'Amount', w: 90, num: true }],
      rows: [
        ...block('Assets', data.assets, 'Total assets'),
        ...block('Liabilities', data.liabilities, 'Total liabilities'),
        ...block('Equity', data.equity, 'Total equity'),
        { c: ['', 'Total liabilities + equity', data.totalLiabilitiesAndEquity], b: true }
      ],
      note: data.balanced ? 'Assets equal liabilities plus equity.' : `OUT OF BALANCE by ${money(data.difference)}.`
    };
  }
  if (report === 'pl') {
    return {
      title: REPORTS.pl,
      cols: [{ label: 'Section', w: 120 }, { label: 'Account', w: 285 }, { label: 'Amount', w: 90, num: true }],
      rows: [
        { c: ['Income', '', ''], b: true },
        ...data.income.items.map((i) => ({ c: ['', `${i.code} · ${i.name}`, i.amount] })),
        { c: ['', 'Net income (after refunds)', data.income.total], b: true },
        { c: ['Expenses', '', ''], b: true },
        ...data.expenses.items.map((i) => ({ c: ['', `${i.code} · ${i.name}`, i.amount] })),
        { c: ['', 'Total expenses', data.expenses.total], b: true },
        { c: [data.netProfit >= 0 ? 'Net profit' : 'Net loss', '', data.netProfit], b: true }
      ],
      note: ''
    };
  }
  return {
    title: REPORTS.aging,
    cols: [{ label: 'Bill', w: 80 }, { label: 'Vendor', w: 175 }, { label: 'Due', w: 80 }, { label: 'Days overdue', w: 70, num: true }, { label: 'Balance', w: 90, num: true }],
    rows: [
      ...data.rows.map((r) => ({ c: [r.billNumber, r.vendorName, day(r.dueDate), r.daysOverdue, r.balance] })),
      { c: ['', 'Total owed', '', '', data.total], b: true }
    ],
    note: ''
  };
}

// ── CSV ──────────────────────────────────────────────────────────────────────
// Text that starts with = + - @ would run as a formula in Excel; a leading apostrophe stops that.
function cell(value) {
  if (typeof value === 'number') return String(value);
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
const line = (cells) => cells.map(cell).join(',');

export function buildCsv(reports, brand, meta) {
  const out = [];
  for (const { report, data } of reports) {
    const t = tableFor(report, data);
    out.push(line([brand.name || 'NutriGold']));
    out.push(line([t.title]));
    if (report !== 'aging' && report !== 'recon') out.push(line([BASIS_LABEL[meta.basis] || BASIS_LABEL.accrual]));
    out.push(line([periodText(report, meta, data)]));
    out.push('');
    out.push(line(t.cols.map((c) => c.label)));
    for (const row of t.rows) out.push(line(row.c));
    if (t.note) out.push(line([t.note]));
    out.push('', '');
  }
  return `﻿${out.join('\r\n')}`; // BOM so Excel reads the ₹-free UTF-8 text correctly
}

// ── PDF ──────────────────────────────────────────────────────────────────────
/** Cuts text to one line that fits `width` (pdfkit's own ellipsis wraps onto a second line instead). */
function fit(doc, value, width) {
  let text = String(value ?? '');
  if (doc.widthOfString(text) <= width) return text;
  while (text.length > 1 && doc.widthOfString(`${text}…`) > width) text = text.slice(0, -1);
  return `${text.trimEnd()}…`;
}

function drawTable(doc, t) {
  const total = t.cols.reduce((s, c) => s + c.w, 0);
  let y = 156;
  const size = t.size || 9.5;
  const headRow = () => {
    doc.font('Helvetica-Bold').fontSize(Math.min(9, size)).fillColor('#6f4724');
    let x = 50;
    for (const c of t.cols) {
      doc.text(c.label, x, y, { width: c.w - 6, align: c.num ? 'right' : 'left', lineBreak: false });
      x += c.w;
    }
    doc.moveTo(50, y + 14).lineTo(50 + total, y + 14).strokeColor('#d9c3a4').stroke();
    y += 20;
  };
  if (!t.noHead) headRow();
  for (const row of t.rows) {
    if (y > 760) {
      doc.addPage();
      y = 60;
      if (!t.noHead) headRow();
    }
    if (row.gap) y += 8;
    doc.font(row.b || row.head ? 'Helvetica-Bold' : row.i ? 'Helvetica-Oblique' : 'Helvetica').fontSize(size).fillColor('#111');
    let x = 50;
    row.c.forEach((value, i) => {
      const col = t.cols[i];
      if (row.wide && i < 3) {
        // label across the first three columns, its figure in the amount column
        const span = t.cols[0].w + t.cols[1].w + t.cols[2].w;
        if (i === 0) doc.text(fit(doc, value, span - 8), x, y, { width: span - 6, lineBreak: false });
        x += col.w;
        return;
      }
      if (row.span && i === 0) {
        // an account heading runs across the whole table
        doc.text(fit(doc, value, total - 8), x, y, { width: total - 6, lineBreak: false });
        x += col.w;
        return;
      }
      if (row.span) return;
      const text = typeof value === 'number' ? (col.num && t.cols[i].label === 'Days overdue' ? String(value) : money(value)) : String(value ?? '');
      doc.text(fit(doc, text, col.w - 8), x, y, { width: col.w - 6, align: col.num ? 'right' : 'left', lineBreak: false });
      x += col.w;
    });
    if (row.head) doc.moveTo(50, y + 12).lineTo(50 + total, y + 12).strokeColor('#555').lineWidth(0.7).stroke();
    if (row.rule) doc.moveTo(50 + total - t.cols[4].w - t.cols[3].w, y + 12).lineTo(50 + total - t.cols[4].w, y + 12).strokeColor('#111').lineWidth(0.9).stroke();
    if (row.b && !t.noHead) doc.moveTo(50, y - 3).lineTo(50 + total, y - 3).strokeColor('#e8dcc7').lineWidth(0.5).stroke();
    y += 17;
  }
  if (t.note) {
    doc.font('Helvetica-Oblique').fontSize(9).fillColor(t.note.startsWith('OUT') ? '#b91c1c' : '#047857').text(t.note, 50, y + 8, { width: total, lineBreak: false });
  }
}

/** One or several reports in one PDF; each report starts on its own page and carries the letterhead. */
export function buildPdf(reports, brand, meta) {
  return render((doc) => {
    reports.forEach(({ report, data }, index) => {
      if (index > 0) doc.addPage();
      const t = tableFor(report, data);
      const right = [];
      if (report !== 'aging' && report !== 'recon') right.push(['Basis', (BASIS_LABEL[meta.basis] || BASIS_LABEL.accrual).replace(' basis', '')]);
      right.push(['Printed', day(meta.generatedAt)]);
      header(doc, t.title, right, brand);
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#111').text(periodText(report, meta, data), 50, 116, { width: 495, lineBreak: false });
      const sub = [brand.address, brand.gstin ? `GSTIN ${brand.gstin}` : '', brand.fssai ? `FSSAI ${brand.fssai}` : '', brand.phone, brand.email].filter(Boolean).join('  ·  ');
      if (sub) doc.font('Helvetica').fontSize(8.5).fillColor('#666').text(sub, 50, 131, { width: 495, lineBreak: false, ellipsis: true });
      drawTable(doc, t);
    });
  });
}
