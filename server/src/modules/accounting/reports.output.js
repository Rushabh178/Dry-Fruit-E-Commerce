// Turns report data into downloadable files: CSV (opens in Excel) and PDF with the company letterhead.
import { header, render } from './documents.js';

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
const money = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Plain description of what a report covers, used in headings. */
function periodText(report, meta, data = {}) {
  if (report === 'aging') return `As of ${day(meta.generatedAt)}`;
  if (report === 'recon') return `${data.number} · ${data.accountName} (${data.account}) · statement closing ${day(data.closingDate)} · ${data.status === 'posted' ? `posted ${day(data.postedAt)}` : 'DRAFT, not posted'}`;
  if (report === 'pl' || report === 'ledger') return `${meta.from ? day(meta.from) : 'Beginning'} to ${meta.to ? day(meta.to) : day(meta.generatedAt)}`;
  const end = meta.asOf ? day(meta.asOf) : day(meta.generatedAt);
  // With a start date the sheet also carries the opening (brought-forward) position.
  return meta.from ? `${day(meta.from)} to ${end} · opening and closing` : `As of ${end}`;
}

/**
 * One report as a table: { title, cols: [{ label, w, num }], rows: [{ c: [...], b? }], note }.
 * `b` marks a total row. Numbers stay numbers so CSV keeps them numeric.
 */
export function tableFor(report, data) {
  if (report === 'recon') {
    const s = data.summary || {};
    const TYPE = { deposit: 'Deposit', check: 'Check', other: 'Other (JE)' };
    const sum = (label, v, b) => ({ c: ['', '', label, '', v], b });
    const itemRows = (rows) => rows.map((i) => ({ c: [day(i.date), `#${i.entryNo}`, i.memo, TYPE[i.type] || i.type, i.amount] }));
    const ticked = (data.items || []).filter((i) => i.cleared);
    const open = (data.items || []).filter((i) => !i.cleared);
    return {
      title: REPORTS.recon,
      size: 8.5,
      cols: [{ label: 'Date', w: 58 }, { label: 'Entry', w: 40 }, { label: 'Description', w: 212 }, { label: 'Type', w: 60 }, { label: 'Amount', w: 125, num: true }],
      rows: [
        { c: ['General ledger', '', '', '', ''], b: true, span: true },
        sum('G/L balance at closing day', s.glBalance),
        sum('+/- Book reconciling items', s.bookItemsTotal),
        sum('Reconciled G/L balance', s.reconciledGL, true),
        { c: ['Bank statement', '', '', '', ''], b: true, span: true },
        sum('Balance per bank statement', s.statementBalance),
        sum('+ Deposits in transit', s.depositsInTransit),
        sum('- Outstanding checks', s.outstandingChecks),
        sum('+/- Other items', s.otherItems),
        sum('+/- Bank reconciling items', s.bankItemsTotal),
        sum('Reconciled statement balance', s.reconciledStatement, true),
        sum(s.balanced ? 'Difference' : 'DIFFERENCE', s.difference, true),
        { c: [`Cleared with the statement: deposits ${money(s.totals?.deposits)} · checks ${money(s.totals?.checks)} · other ${money(s.totals?.other)}`, '', '', '', ''], i: true, span: true },
        { c: [`Cleared items (${ticked.length})`, '', '', '', ''], b: true, span: true },
        ...itemRows(ticked),
        { c: [`Outstanding at closing day (${open.length})`, '', '', '', ''], b: true, span: true },
        ...itemRows(open),
        ...(data.bookItems?.length ? [{ c: ['Book adjustments posted to the journal', '', '', '', ''], b: true, span: true }, ...data.bookItems.map((i) => ({ c: [day(i.date), '', `${i.memo} (account ${i.offsetAccount})`, 'Book', i.amount] }))] : []),
        ...(data.bankItems?.length ? [{ c: ['Bank-side adjustments (statement only)', '', '', '', ''], b: true, span: true }, ...data.bankItems.map((i) => ({ c: ['', '', i.memo, 'Bank', i.amount] }))] : [])
      ],
      note: data.notes ? `Note: ${data.notes}` : s.balanced ? 'Reconciled: statement and ledger agree.' : 'OUT OF BALANCE: this reconciliation has not been posted.'
    };
  }
  if (report === 'trial' && data.hasOpening) {
    return {
      title: REPORTS.trial,
      size: 8,
      cols: [
        { label: 'Code', w: 36 },
        { label: 'Account', w: 123 },
        { label: 'Opening Dr', w: 56, num: true },
        { label: 'Opening Cr', w: 56, num: true },
        { label: 'Period Dr', w: 56, num: true },
        { label: 'Period Cr', w: 56, num: true },
        { label: 'Closing Dr', w: 56, num: true },
        { label: 'Closing Cr', w: 56, num: true }
      ],
      rows: [
        ...data.rows.map((r) => ({ c: [r.code, r.name, r.openingDebit || '', r.openingCredit || '', r.periodDebit || '', r.periodCredit || '', r.debit || '', r.credit || ''] })),
        { c: ['', 'Total', data.totalOpeningDebit, data.totalOpeningCredit, data.totalPeriodDebit, data.totalPeriodCredit, data.totalDebit, data.totalCredit], b: true }
      ],
      note: data.balanced ? 'Debits and credits are equal.' : `OUT OF BALANCE by ${money(data.difference)}.`
    };
  }
  if (report === 'trial') {
    return {
      title: REPORTS.trial,
      cols: [{ label: 'Code', w: 60 }, { label: 'Account', w: 255 }, { label: 'Debit', w: 90, num: true }, { label: 'Credit', w: 90, num: true }],
      rows: [
        ...data.rows.map((r) => ({ c: [r.code, r.name, r.debit || '', r.credit || ''] })),
        { c: ['', 'Total', data.totalDebit, data.totalCredit], b: true }
      ],
      note: data.balanced ? 'Debits and credits are equal.' : `OUT OF BALANCE by ${money(data.difference)}.`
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
    const rows = [];
    for (const a of data.accounts) {
      rows.push({ c: [`${a.code} · ${a.name}`, '', '', '', '', ''], b: true, span: true });
      rows.push({ c: ['', '', 'Balance brought forward', '', '', a.opening], i: true });
      for (const r of a.rows) rows.push({ c: [day(r.date), `#${r.entryNo}`, r.memo, r.debit || '', r.credit || '', r.balance] });
      rows.push({ c: ['', '', 'Total movement / balance carried forward', a.totalDebit, a.totalCredit, a.closing], b: true });
    }
    return {
      title: REPORTS.ledger,
      size: 8.5,
      cols: [{ label: 'Date', w: 58 }, { label: 'Entry', w: 38 }, { label: 'Description', w: 189 }, { label: 'Debit', w: 70, num: true }, { label: 'Credit', w: 70, num: true }, { label: 'Balance', w: 70, num: true }],
      rows,
      note: rows.length ? 'Balances are shown on each account’s normal side (debit for assets and expenses, credit for the rest).' : 'No postings in this period.'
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
  headRow();
  for (const row of t.rows) {
    if (y > 760) {
      doc.addPage();
      y = 60;
      headRow();
    }
    doc.font(row.b ? 'Helvetica-Bold' : row.i ? 'Helvetica-Oblique' : 'Helvetica').fontSize(size).fillColor('#111');
    let x = 50;
    row.c.forEach((value, i) => {
      const col = t.cols[i];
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
    if (row.b) doc.moveTo(50, y - 3).lineTo(50 + total, y - 3).strokeColor('#e8dcc7').lineWidth(0.5).stroke();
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
