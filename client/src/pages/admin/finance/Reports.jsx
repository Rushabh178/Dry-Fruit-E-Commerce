import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AccountTransactions, { TYPE } from '../../../components/finance/AccountTransactions.jsx';
import BasisToggle from '../../../components/finance/BasisToggle.jsx';
import ReportSheet, { fig, grand, line, rc, rh, rn, subtotal } from '../../../components/finance/ReportSheet.jsx';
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

/** Loads a report and covers the loading / failed states, so each report only has to draw itself. */
function Loaded({ q, children }) {
  if (q.loading && !q.data) return <Loading />;
  if (!q.data) return <Empty>{q.error || 'Could not load.'}</Empty>;
  return children(q.data);
}

function Verdict({ ok, children }) {
  return <p className={`rounded-xl px-3 py-2 text-sm ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? '✓ ' : '✗ '}{children}</p>;
}

/** A figure that opens the transactions behind it. */
function Drill({ account, value, onPick }) {
  if (!value) return fig(value);
  if (!account.code || account.type === 'unknown') return fig(value);
  return (
    <button type="button" onClick={() => onPick(account)} aria-label={`Show transactions for ${account.name}`} className="tabular-nums text-brand-700 underline decoration-brand-300 underline-offset-2 hover:text-brand-900">
      {fig(value)}
    </button>
  );
}

/** One line per account: beginning balance, movement, ending balance. Used by the trial balance and the concise ledger. */
function BalancesTable({ rows, totals, onPick }) {
  return (
    <table className="min-w-full">
      <thead>
        <tr>
          <th className={`${rh} text-left`}>Code</th><th className={`${rh} text-left`}>Account</th>
          {['Beginning balance', 'Debit', 'Credit', 'Ending balance'].map((label) => <th key={label} className={`${rh} text-right`}>{label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.code} className={line}>
            <td className={`${rc} font-mono text-xs text-stone-500`}>{r.code}</td><td className={rc}>{r.name}</td>
            <td className={rn}>{fig(r.beginning)}</td>
            <td className={rn}><Drill account={r} value={r.debit} onPick={onPick} /></td>
            <td className={rn}><Drill account={r} value={r.credit} onPick={onPick} /></td>
            <td className={`${rn} font-medium`}>{fig(r.ending)}</td>
          </tr>
        ))}
        <tr className={grand}>
          <td className={rc} colSpan="2">Total</td>
          <td className={rn}>{fig(totals.beginning)}</td><td className={rn}>{fig(totals.debit)}</td><td className={rn}>{fig(totals.credit)}</td><td className={rn}>{fig(totals.ending)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function TrialBalance({ from, asOf, basis }) {
  const q = useLoad(() => accounting.trialBalance({ from, asOf, basis }), [from, asOf, basis]);
  const [picked, setPicked] = useState(null);
  return (
    <Loaded q={q}>
      {(d) => (
        <div className="space-y-3">
          <Verdict ok={d.balanced}>{d.balanced ? 'Debits and credits are equal.' : `Out of balance by ${inr(d.difference)} — open Health check.`}</Verdict>
          <ReportSheet company={d.company} title="Trial balance" period={`${fmtDate(from)} to ${fmtDate(asOf)}`} basis={basis} footer="Debit balances are positive; credit balances are in brackets. Click a debit or credit amount to see its transactions.">
            <BalancesTable
              rows={d.rows.map((r) => ({ ...r, beginning: r.opening, debit: r.periodDebit, credit: r.periodCredit, ending: r.closing }))}
              totals={{ beginning: d.totalOpening, debit: d.totalPeriodDebit, credit: d.totalPeriodCredit, ending: d.totalClosing }}
              onPick={setPicked}
            />
          </ReportSheet>
          {picked ? <AccountTransactions code={picked.code} name={picked.name} from={from} to={asOf} basis={basis} onClose={() => setPicked(null)} /> : null}
        </div>
      )}
    </Loaded>
  );
}

/** Headline figures at the top of a statement. */
function Headline({ items }) {
  return (
    <dl className="mb-5 grid divide-y divide-stone-200 rounded-lg border border-stone-200 bg-stone-50 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {items.map(([label, value, tone = 'text-stone-900']) => (
        <div key={label} className="px-4 py-3">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500">{label}</dt>
          <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${tone}`}>{value < 0 ? `(₹${fig(-value)})` : `₹${value ? fig(value) : '0.00'}`}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A statement read top to bottom: every section sits in the same table, so the figures line up in one column.
 * `columns` names the figure columns and `values` picks them from a line or a section.
 */
function Statement({ columns, sections, totals, onPick }) {
  const span = columns.length + 1;
  return (
    <table className="w-full">
      <thead>
        <tr><th className={`${rh} text-left`}>Account</th>{columns.map((c) => <th key={c} className={`${rh} text-right`}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {sections.map((s) => (
          <Fragment key={s.title}>
            <tr><td colSpan={span} className="px-3 pb-1 pt-4 text-xs font-bold uppercase tracking-[0.14em] text-brand-800">{s.title}</td></tr>
            {s.items.length === 0 ? <tr className={line}><td colSpan={span} className={`${rc} text-stone-500 sm:pl-7`}>Nothing in this period</td></tr> : null}
            {s.items.map((item) => (
              <tr key={item.code + item.name} className={line}>
                <td className={`${rc} sm:pl-7`}>
                  {item.code ? (
                    <button type="button" onClick={() => onPick(item)} className="text-left hover:text-brand-700 hover:underline">
                      <span className="mr-2 hidden font-mono text-xs text-stone-400 sm:inline">{item.code}</span>{item.name}
                    </button>
                  ) : item.name}
                </td>
                {item.values.map((v, i) => <td key={columns[i]} className={rn}>{fig(v)}</td>)}
              </tr>
            ))}
            <tr className={subtotal}><td className={rc}>{s.totalLabel}</td>{s.values.map((v, i) => <td key={columns[i]} className={rn}>{fig(v)}</td>)}</tr>
          </Fragment>
        ))}
        {totals.map(([label, values]) => (
          <tr key={label} className={grand}><td className={rc}>{label}</td>{values.map((v, i) => <td key={columns[i]} className={rn}>{fig(v)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

function BalanceSheet({ from, asOf, basis }) {
  const q = useLoad(() => accounting.balanceSheet({ from, asOf, basis }), [from, asOf, basis]);
  const [picked, setPicked] = useState(null);
  return (
    <Loaded q={q}>
      {(d) => {
        const two = d.hasOpening;
        const pick = (now, then) => (two ? [then, now] : [now]);
        const section = (title, part, totalLabel) => ({
          title,
          totalLabel,
          items: part.items.map((i) => ({ ...i, values: pick(i.amount, i.opening) })),
          values: pick(part.total, part.openingTotal)
        });
        return (
          <div className="space-y-3">
            <Verdict ok={d.balanced}>{d.balanced ? 'Assets equal liabilities plus equity.' : `Assets and liabilities + equity differ by ${inr(d.difference)} — open Health check.`}</Verdict>
            <ReportSheet narrow company={d.company} title="Balance sheet" period={`As at ${fmtDate(asOf)}`} basis={basis} footer="Click an account to see its transactions.">
              <Headline items={[['Total assets', d.assets.total], ['Total liabilities', d.liabilities.total], ['Total equity', d.equity.total]]} />
              <Statement
                columns={two ? ['Beginning balance', 'Ending balance'] : ['Balance']}
                sections={[section('Assets', d.assets, 'Total assets'), section('Liabilities', d.liabilities, 'Total liabilities'), section('Equity', d.equity, 'Total equity')]}
                totals={[['Total liabilities + equity', pick(d.totalLiabilitiesAndEquity, d.openingTotalLiabilitiesAndEquity)]]}
                onPick={setPicked}
              />
            </ReportSheet>
            {picked ? <AccountTransactions code={picked.code} name={picked.name} from={from} to={asOf} basis={basis} onClose={() => setPicked(null)} /> : null}
          </div>
        );
      }}
    </Loaded>
  );
}

function ProfitLoss({ from, to, basis }) {
  const q = useLoad(() => accounting.profitLoss({ from, to, basis }), [from, to, basis]);
  const [picked, setPicked] = useState(null);
  return (
    <Loaded q={q}>
      {(d) => {
        const result = d.netProfit >= 0 ? 'Net profit' : 'Net loss';
        const section = (title, part, totalLabel) => ({ title, totalLabel, items: part.items.map((i) => ({ ...i, values: [i.amount] })), values: [part.total] });
        return (
          <div className="space-y-3">
            <ReportSheet narrow company={d.company} title="Profit & loss" period={`${fmtDate(from)} to ${fmtDate(to)}`} basis={basis} footer="Stock bought for resale sits on the balance sheet as inventory; only operating costs count as expenses here. Click an account to see its transactions.">
              <Headline items={[['Net income', d.income.total], ['Total expenses', d.expenses.total], [result, d.netProfit, d.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700']]} />
              <Statement
                columns={['Amount']}
                sections={[section('Income', d.income, 'Net income (after refunds)'), section('Expenses', d.expenses, 'Total expenses')]}
                totals={[[result, [d.netProfit]]]}
                onPick={setPicked}
              />
            </ReportSheet>
            {picked ? <AccountTransactions code={picked.code} name={picked.name} from={from} to={to} basis={basis} onClose={() => setPicked(null)} /> : null}
          </div>
        );
      }}
    </Loaded>
  );
}

function LedgerDetail({ accounts, totals }) {
  return (
    <table className="min-w-full">
      <thead>
        <tr>
          {['Date', 'Entry', 'Type', 'Reference', 'Description'].map((h) => <th key={h} className={`${rh} text-left`}>{h}</th>)}
          {['Debit', 'Credit', 'Balance'].map((h) => <th key={h} className={`${rh} text-right`}>{h}</th>)}
        </tr>
      </thead>
      {accounts.map((a) => (
        <tbody key={a.code}>
          <tr><td colSpan="8" className="border-b border-stone-300 px-3 pb-1.5 pt-5 text-sm font-bold text-brand-900"><span className="mr-2 font-mono">{a.code}</span>{a.name}</td></tr>
          <tr className={`${line} text-stone-500`}><td className={rc} colSpan="7">Beginning balance</td><td className={rn}>{fig(a.beginning)}</td></tr>
          {a.rows.map((r, i) => (
            <tr key={`${r.entryId}-${i}`} className={line}>
              <td className={`${rc} whitespace-nowrap`}>{fmtDate(r.date)}</td>
              <td className={`${rc} font-mono text-xs`}>#{r.entryNo}</td>
              <td className={`${rc} whitespace-nowrap`}>{TYPE[r.sourceType] || r.sourceType}</td>
              <td className={`${rc} whitespace-nowrap font-mono text-xs`}>{r.reference || '—'}</td>
              <td className={`${rc} min-w-[14rem]`}>{r.memo}{r.note ? <span className="block text-xs text-stone-500">{r.note}</span> : null}</td>
              <td className={rn}>{r.debit ? fig(r.debit) : ''}</td>
              <td className={rn}>{r.credit ? fig(r.credit) : ''}</td>
              <td className={rn}>{fig(r.running)}</td>
            </tr>
          ))}
          <tr className={subtotal}>
            <td className={rc} colSpan="5">Total {a.name} · ending balance</td>
            <td className={rn}>{fig(a.totalDebit)}</td><td className={rn}>{fig(a.totalCredit)}</td><td className={rn}>{fig(a.ending)}</td>
          </tr>
        </tbody>
      ))}
      <tbody>
        <tr><td colSpan="8" className="h-4" /></tr>
        <tr className={grand}><td className={rc} colSpan="5">Grand total</td><td className={rn}>{fig(totals.debit)}</td><td className={rn}>{fig(totals.credit)}</td><td className={rn} /></tr>
      </tbody>
    </table>
  );
}

const LEDGER_VIEWS = [['detail', 'Detail'], ['concise', 'Concise']];

function GeneralLedger({ from, to, basis, view, onView }) {
  const q = useLoad(() => accounting.generalLedger({ from, to, basis }), [from, to, basis]);
  const [picked, setPicked] = useState(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 no-print">
        <div role="group" aria-label="Ledger view" className="inline-flex rounded-xl border border-brand-200 bg-white p-1">
          {LEDGER_VIEWS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => onView(key)} className={`rounded-lg px-4 py-1.5 text-sm ${view === key ? 'bg-brand-800 font-semibold text-white' : 'text-brand-700'}`}>{label}</button>
          ))}
        </div>
        <p className="text-xs text-stone-500">{view === 'detail' ? 'Every transaction, account by account.' : 'One line per account: balances and totals only.'}</p>
      </div>
      <Loaded q={q}>
        {(d) =>
          !d.accounts.length ? <Empty>No postings in this period.</Empty> : (
            <ReportSheet company={d.company} title={`General ledger — ${view === 'detail' ? 'detail' : 'concise'}`} period={`${fmtDate(from)} to ${fmtDate(to)}`} basis={basis} footer="Debit balances are positive; credit balances are in brackets.">
              {view === 'detail' ? <LedgerDetail accounts={d.accounts} totals={d.totals} /> : (
                <BalancesTable rows={d.accounts.map((a) => ({ ...a, debit: a.totalDebit, credit: a.totalCredit }))} totals={d.totals} onPick={setPicked} />
              )}
            </ReportSheet>
          )
        }
      </Loaded>
      {picked ? <AccountTransactions code={picked.code} name={picked.name} from={from} to={to} basis={basis} onClose={() => setPicked(null)} /> : null}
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
  const [ledgerView, setLedgerView] = useState('detail');

  const [from, to] = useMemo(() => {
    if (kind === 'custom') return [cFrom, cTo];
    if (kind === 'months') return [`${mFrom}-01`, lastDayOf(mTo)];
    return presetRange(kind);
  }, [kind, cFrom, cTo, mFrom, mTo]);
  const bad = !from || !to || from > to;
  const isPl = tab === 'pl';

  const exportAs = (format, report) =>
    act(() => downloadReport({ report, format, basis, from, to, asOf: to, view: ledgerView }), 'Download started.');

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

      {bad ? <Empty>Pick a start date that is on or before the end date.</Empty> : tab === 'trial' ? <TrialBalance from={from} asOf={to} basis={basis} /> : tab === 'balance' ? <BalanceSheet from={from} asOf={to} basis={basis} /> : isPl ? <ProfitLoss from={from} to={to} basis={basis} /> : tab === 'ledger' ? <GeneralLedger from={from} to={to} basis={basis} view={ledgerView} onView={setLedgerView} /> : (
        <>
          <p className="text-xs text-stone-500">Payables are what you owe vendors, so this report is always shown from the accrual book, as of today.</p>
          <Aging />
        </>
      )}

      {can('accounting.settings') ? <p className="text-xs text-stone-500 no-print">The logo, company name and registration numbers on these PDFs come from <Link className="font-semibold underline" to="/admin/finance/settings">Business settings</Link>.</p> : null}
    </section>
  );
}
