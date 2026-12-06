import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import BasisToggle from '../../../components/finance/BasisToggle.jsx';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, downloadReport } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const TABS = [
  ['trial', 'Trial balance'],
  ['balance', 'Balance sheet'],
  ['pl', 'Profit & loss'],
  ['ledger', 'General ledger'],
  ['aging', 'Payables ageing']
];

/** A statement section. With `openingTotal` set, each line shows the balance at the start of the period next to the closing one. */
function Block({ title, items, total, totalLabel, openingTotal }) {
  const two = openingTotal !== undefined;
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold uppercase tracking-[0.1em] text-brand-700">{title}</h3>
      <table className="w-full text-sm">
        {two ? <thead><tr className="text-[11px] uppercase tracking-[0.08em] text-stone-500"><th className="text-left font-semibold">&nbsp;</th><th className="text-right font-semibold">Opening</th><th className="pl-3 text-right font-semibold">Closing</th></tr></thead> : null}
        <tbody>
          {items.length === 0 ? <tr><td className="py-1 text-stone-500">Nothing</td></tr> : items.map((i) => (
            <tr key={i.code + i.name} className="border-b border-brand-50">
              <td className="py-1.5 pr-2">{i.code ? <Link className="text-brand-700 hover:underline" to="/admin/finance/ledger">{i.code} · {i.name}</Link> : i.name}</td>
              {two ? <td className="py-1.5 text-right text-stone-600">{inr(i.opening)}</td> : null}
              <td className={`py-1.5 text-right ${two ? 'pl-3' : ''}`}>{inr(i.amount)}</td>
            </tr>
          ))}
          <tr className="font-semibold"><td className="pt-2">{totalLabel || `Total ${title.toLowerCase()}`}</td>{two ? <td className="pt-2 text-right">{inr(openingTotal)}</td> : null}<td className={`pt-2 text-right ${two ? 'pl-3' : ''}`}>{inr(total)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function Verdict({ ok, children }) {
  return <p className={`rounded-xl px-3 py-2 text-sm ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? '✓ ' : '✗ '}{children}</p>;
}

function TrialBalance({ from, asOf, basis }) {
  const q = useLoad(() => accounting.trialBalance({ from, asOf, basis }), [from, asOf, basis]);
  const d = q.data;
  if (q.loading && !d) return <Loading />;
  if (!d) return <Empty>Could not load.</Empty>;
  return (
    <div className="space-y-3">
      <Verdict ok={d.balanced}>{d.balanced ? `Debits and credits both total ${inr(d.totalDebit)}.` : `Out of balance by ${inr(d.difference)} — open Health check.`}</Verdict>
      <TableWrap>
        <table className="min-w-full">
          <thead className="bg-brand-50/70">
            <tr>
              <th className={th} rowSpan="2">Code</th><th className={th} rowSpan="2">Account</th>
              <th className={`${th} border-l border-brand-100 text-center`} colSpan="2">Opening (brought forward)</th>
              <th className={`${th} border-l border-brand-100 text-center`} colSpan="2">Period movement</th>
              <th className={`${th} border-l border-brand-100 text-center`} colSpan="2">Closing (carried forward)</th>
            </tr>
            <tr>
              {['Debit', 'Credit', 'Debit', 'Credit', 'Debit', 'Credit'].map((label, i) => <th key={i} className={`${th} text-right ${i % 2 === 0 ? 'border-l border-brand-100' : ''}`}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.code} className="border-t border-brand-100">
                <td className={`${td} font-mono`}>{r.code}</td><td className={td}>{r.name}</td>
                {[r.openingDebit, r.openingCredit, r.periodDebit, r.periodCredit, r.debit, r.credit].map((v, i) => <td key={i} className={`${td} text-right ${i % 2 === 0 ? 'border-l border-brand-100' : ''}`}>{v ? inr(v) : ''}</td>)}
              </tr>
            ))}
            <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold">
              <td className={td} colSpan="2">Total</td>
              {[d.totalOpeningDebit, d.totalOpeningCredit, d.totalPeriodDebit, d.totalPeriodCredit, d.totalDebit, d.totalCredit].map((v, i) => <td key={i} className={`${td} text-right ${i % 2 === 0 ? 'border-l border-brand-100' : ''}`}>{inr(v)}</td>)}
            </tr>
          </tbody>
        </table>
      </TableWrap>
    </div>
  );
}

function BalanceSheet({ from, asOf, basis }) {
  const q = useLoad(() => accounting.balanceSheet({ from, asOf, basis }), [from, asOf, basis]);
  const d = q.data;
  if (q.loading && !d) return <Loading />;
  if (!d) return <Empty>Could not load.</Empty>;
  return (
    <div className="space-y-3">
      <Verdict ok={d.balanced}>{d.balanced ? 'Assets equal liabilities plus equity.' : `Assets and liabilities + equity differ by ${inr(d.difference)} — open Health check.`}</Verdict>
      <div className="grid gap-5 rounded-2xl border border-brand-100 bg-white p-4 md:grid-cols-2">
        <Block title="Assets" items={d.assets.items} total={d.assets.total} openingTotal={d.assets.openingTotal} totalLabel="Total assets" />
        <div className="space-y-5">
          <Block title="Liabilities" items={d.liabilities.items} total={d.liabilities.total} openingTotal={d.liabilities.openingTotal} />
          <Block title="Equity" items={d.equity.items} total={d.equity.total} openingTotal={d.equity.openingTotal} />
          <p className="flex justify-between border-t-2 border-brand-200 pt-2 text-sm font-semibold"><span>Liabilities + equity</span><span>{d.hasOpening ? `${inr(d.openingTotalLiabilitiesAndEquity)} → ` : ''}{inr(d.totalLiabilitiesAndEquity)}</span></p>
        </div>
      </div>
    </div>
  );
}

function ProfitLoss({ from, to, basis }) {
  const q = useLoad(() => accounting.profitLoss({ from, to, basis }), [from, to, basis]);
  const d = q.data;
  if (q.loading && !d) return <Loading />;
  if (!d) return <Empty>Could not load.</Empty>;
  return (
    <div className="space-y-3">
      <div className="grid gap-5 rounded-2xl border border-brand-100 bg-white p-4 md:grid-cols-2">
        <Block title="Income" items={d.income.items} total={d.income.total} totalLabel="Net income (after refunds)" />
        <Block title="Expenses" items={d.expenses.items} total={d.expenses.total} />
      </div>
      <p className={`rounded-xl px-3 py-3 text-base font-semibold ${d.netProfit >= 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
        {d.netProfit >= 0 ? 'Net profit' : 'Net loss'}: {inr(d.netProfit)}
      </p>
      <p className="text-xs text-stone-500">Stock bought for resale sits on the balance sheet as inventory; only operating costs count as expenses here.</p>
    </div>
  );
}

function GeneralLedger({ from, to, basis }) {
  const q = useLoad(() => accounting.generalLedger({ from, to, basis }), [from, to, basis]);
  const d = q.data;
  if (q.loading && !d) return <Loading />;
  if (!d) return <Empty>Could not load.</Empty>;
  if (!d.accounts.length) return <Empty>No postings in this period.</Empty>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-stone-500">Each account starts with its balance brought forward from before {fmtDate(from)} and ends with the balance carried forward at {fmtDate(to)}. Open an account to see every posting.</p>
      {d.accounts.map((a) => (
        <details key={a.code} className="rounded-2xl border border-brand-100 bg-white">
          <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-4 py-3 text-sm">
            <span className="font-semibold text-brand-900">{a.code} · {a.name}</span>
            <span className="text-stone-600">{inr(a.opening)} <span aria-hidden>→</span> <strong className="text-brand-900">{inr(a.closing)}</strong></span>
          </summary>
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Date</th><th className={th}>Entry</th><th className={th}>Description</th><th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th><th className={`${th} text-right`}>Balance</th></tr></thead>
              <tbody>
                <tr className="border-t border-brand-100 bg-stone-50"><td className={td} colSpan="5">Balance brought forward</td><td className={`${td} text-right font-semibold`}>{inr(a.opening)}</td></tr>
                {a.rows.map((r, i) => (
                  <tr key={`${r.entryId}-${i}`} className="border-t border-brand-100">
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td><td className={`${td} font-mono`}>#{r.entryNo}</td><td className={td}>{r.memo}</td>
                    <td className={`${td} text-right`}>{r.debit ? inr(r.debit) : ''}</td><td className={`${td} text-right`}>{r.credit ? inr(r.credit) : ''}</td><td className={`${td} text-right`}>{inr(r.balance)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold"><td className={td} colSpan="3">Total movement</td><td className={`${td} text-right`}>{inr(a.totalDebit)}</td><td className={`${td} text-right`}>{inr(a.totalCredit)}</td><td className={td}></td></tr>
                <tr className="border-t border-brand-200 bg-brand-100/60 font-semibold"><td className={td} colSpan="5">Balance carried forward</td><td className={`${td} text-right`}>{inr(a.closing)}</td></tr>
              </tbody>
            </table>
          </TableWrap>
        </details>
      ))}
    </div>
  );
}

function Aging() {
  const q = useLoad(() => accounting.aging());
  const d = q.data;
  if (q.loading && !d) return <Loading />;
  if (!d) return <Empty>Could not load.</Empty>;
  const labels = { current: 'Not yet due', d1_30: '1–30 days', d31_60: '31–60 days', d61_90: '61–90 days', d90plus: '90+ days' };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {Object.entries(labels).map(([k, label]) => (
          <div key={k} className="rounded-xl border border-brand-100 bg-white p-3"><p className="text-xs text-stone-500">{label}</p><p className="font-semibold">{inr(d.buckets[k])}</p></div>
        ))}
      </div>
      {d.rows.length === 0 ? <Empty>No unpaid vendor bills.</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70"><tr><th className={th}>Bill</th><th className={th}>Vendor</th><th className={th}>Due</th><th className={th}>Overdue</th><th className={`${th} text-right`}>Balance</th></tr></thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r._id} className="border-t border-brand-100">
                  <td className={`${td} font-mono`}>{r.billNumber}</td><td className={td}>{r.vendorName}</td><td className={td}>{fmtDate(r.dueDate)}</td>
                  <td className={td}>{r.daysOverdue ? <Badge tone="red">{r.daysOverdue} days</Badge> : <Badge tone="green">On time</Badge>}</td>
                  <td className={`${td} text-right font-medium`}>{inr(r.balance)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold"><td className={td} colSpan="4">Total owed</td><td className={`${td} text-right`}>{inr(d.total)}</td></tr>
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  );
}

// ── period helpers (all dates are plain YYYY-MM-DD strings) ──────────────────
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const lastDayOf = (month) => {
  const [y, m] = month.split('-').map(Number);
  return ymd(new Date(y, m, 0));
};
/** Indian financial year: 1 April to 31 March. */
function fyStart(date) {
  const y = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return y;
}
const PRESETS = [
  ['this_month', 'This month'],
  ['last_month', 'Last month'],
  ['this_quarter', 'This quarter'],
  ['this_fy', 'This financial year (Apr–Mar)'],
  ['last_fy', 'Last financial year'],
  ['this_year', 'This calendar year'],
  ['months', 'Month range…'],
  ['custom', 'Custom dates…']
];
function presetRange(kind, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (kind) {
    case 'this_month': return [ymd(new Date(y, m, 1)), ymd(new Date(y, m + 1, 0))];
    case 'last_month': return [ymd(new Date(y, m - 1, 1)), ymd(new Date(y, m, 0))];
    case 'this_quarter': {
      const q = Math.floor(m / 3) * 3;
      return [ymd(new Date(y, q, 1)), ymd(new Date(y, q + 3, 0))];
    }
    case 'this_fy': return [`${fyStart(now)}-04-01`, `${fyStart(now) + 1}-03-31`];
    case 'last_fy': return [`${fyStart(now) - 1}-04-01`, `${fyStart(now)}-03-31`];
    case 'this_year': return [`${y}-01-01`, `${y}-12-31`];
    default: return [`${y}-01-01`, today()];
  }
}
const monthNow = () => today().slice(0, 7);

export default function ReportsPage() {
  const { can } = usePermissions();
  const [tab, setTab] = useState('trial');
  const [basis, setBasis] = useState('accrual');
  const [kind, setKind] = useState('this_fy');
  const [cFrom, setCFrom] = useState(presetRange('this_year')[0]);
  const [cTo, setCTo] = useState(today());
  const [mFrom, setMFrom] = useState(monthNow());
  const [mTo, setMTo] = useState(monthNow());
  const [busy, act] = useAction();

  const [from, to] = useMemo(() => {
    if (kind === 'custom') return [cFrom, cTo];
    if (kind === 'months') return [`${mFrom}-01`, lastDayOf(mTo)];
    return presetRange(kind);
  }, [kind, cFrom, cTo, mFrom, mTo]);
  const bad = !from || !to || from > to;
  const isPl = tab === 'pl';

  const exportAs = (format, report) =>
    act(() => downloadReport({ report, format, basis, from, to, asOf: to }), 'Download started.');

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-900">Reports</h1>
        <p className="text-sm text-stone-600">Choose the book (cash or accrual) and the period, run a report, then download it as PDF or CSV.</p>
      </div>

      <div className="space-y-3 rounded-2xl border border-brand-100 bg-white p-3 sm:p-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div><span className="mb-1 block text-xs font-semibold text-stone-600">Book</span><BasisToggle value={basis} onChange={setBasis} /></div>
          <Field label="Period">
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
              {PRESETS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </Field>
          {kind === 'months' ? (
            <>
              <Field label="From month"><input type="month" className={inputCls} value={mFrom} max={mTo} onChange={(e) => setMFrom(e.target.value)} /></Field>
              <Field label="To month"><input type="month" className={inputCls} value={mTo} min={mFrom} onChange={(e) => setMTo(e.target.value)} /></Field>
            </>
          ) : kind === 'custom' ? (
            <>
              <Field label="From"><input type="date" className={inputCls} value={cFrom} max={cTo} onChange={(e) => setCFrom(e.target.value)} /></Field>
              <Field label="To"><input type="date" className={inputCls} value={cTo} min={cFrom} onChange={(e) => setCTo(e.target.value)} /></Field>
            </>
          ) : null}
        </div>
        <p className="text-xs text-stone-500">
          {basis === 'cash'
            ? 'Cash book: income and costs count only when money is received or paid. Vendor bills show up when you pay them.'
            : 'Accrual book: sales and vendor bills count when they happen, even if the money moves later.'}
          {' '}Period: <strong>{fmtDate(from)} – {fmtDate(to)}</strong>. The trial balance, balance sheet and general ledger show the balance brought forward at the start and carried forward at the end; profit &amp; loss covers the period.
        </p>
        <div className="flex flex-wrap items-center gap-2 border-t border-brand-100 pt-3">
          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-stone-500">Download</span>
          <Btn variant="ghost" disabled={busy || bad} onClick={() => exportAs('pdf', tab)}>This report · PDF</Btn>
          <Btn variant="ghost" disabled={busy || bad} onClick={() => exportAs('csv', tab)}>This report · CSV</Btn>
          <Btn disabled={busy || bad} onClick={() => exportAs('pdf', 'pack')}>All statements · PDF</Btn>
          <Btn variant="ghost" disabled={busy || bad} onClick={() => exportAs('csv', 'pack')}>All statements · CSV</Btn>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 no-print" role="tablist">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`rounded-xl px-3 py-2 text-sm ${tab === key ? 'bg-brand-800 font-semibold text-white' : 'border border-brand-200 bg-white text-brand-700'}`}>{label}</button>
        ))}
      </div>

      {bad ? <Empty>Pick a start date that is on or before the end date.</Empty> : tab === 'trial' ? <TrialBalance from={from} asOf={to} basis={basis} /> : tab === 'balance' ? <BalanceSheet from={from} asOf={to} basis={basis} /> : isPl ? <ProfitLoss from={from} to={to} basis={basis} /> : tab === 'ledger' ? <GeneralLedger from={from} to={to} basis={basis} /> : (
        <>
          <p className="text-xs text-stone-500">Payables are what you owe vendors, so this report is always shown from the accrual book, as of today.</p>
          <Aging />
        </>
      )}

      {can('accounting.settings') ? <p className="text-xs text-stone-500 no-print">The logo, company name and registration numbers on these PDFs come from <Link className="font-semibold underline" to="/admin/finance/settings">Business settings</Link>.</p> : null}
    </section>
  );
}
