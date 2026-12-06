import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, downloadReport } from '../../../services/admin/accountingApi.js';
import BasisToggle from '../../../components/finance/BasisToggle.jsx';
import { Badge, Btn, Empty, Field, Loading, TableWrap, fmtDate, inr, inputCls, td, th, useAction, useLoad } from '../../../components/finance/ui.jsx';

const TYPE_ORDER = ['asset', 'liability', 'equity', 'income', 'expense'];
const TYPE_LABEL = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Expenses' };
const SIDE = { debit: 'Debit', credit: 'Credit' };
const REPORT = { balance_sheet: 'Balance sheet', income_statement: 'Income statement' };

export default function LedgerPage() {
  const { can } = usePermissions();
  const [busy, act] = useAction();
  const [basis, setBasis] = useState('accrual');
  const accountsQ = useLoad(() => accounting.accounts({ basis }), [basis]);
  const [code, setCode] = useState('4000');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const ledgerQ = useLoad(() => accounting.ledger(code, { from, to, basis }), [code, from, to, basis]);

  const accounts = accountsQ.data || [];
  const grouped = useMemo(() => TYPE_ORDER.map((type) => ({ type, items: accounts.filter((a) => a.type === type) })).filter((g) => g.items.length), [accounts]);
  const totals = useMemo(() => ({ debit: accounts.reduce((s, a) => s + a.debit, 0), credit: accounts.reduce((s, a) => s + a.credit, 0) }), [accounts]);
  const tally = Math.round((totals.debit - totals.credit) * 100) === 0;
  const l = ledgerQ.data;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">General ledger</h1>
          <p className="text-sm text-stone-600">Pick an account on the left to see every debit and credit behind its balance.</p>
        </div>
        <BasisToggle value={basis} onChange={setBasis} />
      </div>
      {can('accounting.reports') ? (
        <div className="flex flex-wrap items-center gap-2 no-print">
          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-stone-500">All accounts{from || to ? ` · ${from ? fmtDate(from) : 'start'} – ${to ? fmtDate(to) : 'today'}` : ''}</span>
          <Btn variant="ghost" disabled={busy} onClick={() => act(() => downloadReport({ report: 'ledger', format: 'pdf', basis, from: from || undefined, to: to || undefined }), 'Download started.')}>General ledger · PDF</Btn>
          <Btn variant="ghost" disabled={busy} onClick={() => act(() => downloadReport({ report: 'ledger', format: 'csv', basis, from: from || undefined, to: to || undefined }), 'Download started.')}>General ledger · CSV</Btn>
          <span className="text-xs text-stone-500">Every account with its balance brought forward, postings and balance carried forward. Uses the dates on the right.</span>
        </div>
      ) : null}

      <div className={`rounded-2xl border px-4 py-3 text-sm ${tally ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
        All accounts together — Debits {inr(totals.debit)} · Credits {inr(totals.credit)} ·{' '}
        {tally ? '✓ they tally' : <>✗ out by {inr(Math.abs(totals.debit - totals.credit))} — see <Link className="underline" to="/admin/finance/health">Health check</Link></>}
      </div>

      <div className="grid gap-4 md:grid-cols-[19rem_1fr]">
        {/* Accounts: a dropdown on phones, a list on tablets and up */}
        <div className="md:hidden">
          <Field label="Account">
            <select className={inputCls} value={code} onChange={(e) => setCode(e.target.value)}>
              {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name} ({inr(a.balance)})</option>)}
            </select>
          </Field>
        </div>
        <aside className="hidden max-h-[75vh] overflow-y-auto rounded-2xl border border-brand-100 bg-white md:block" aria-label="Accounts">
          {accountsQ.loading ? <Loading /> : grouped.map((g) => (
            <div key={g.type}>
              <p className="sticky top-0 bg-brand-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700">{TYPE_LABEL[g.type]}</p>
              {g.items.map((a) => (
                <button
                  key={a.code}
                  type="button"
                  onClick={() => setCode(a.code)}
                  aria-current={a.code === code}
                  className={`block w-full border-t border-brand-50 px-3 py-2 text-left text-sm transition ${a.code === code ? 'bg-brand-100' : 'hover:bg-brand-50'}`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-brand-900">{a.code} · {a.name}</span>
                    <span className="whitespace-nowrap font-semibold">{inr(a.balance)}</span>
                  </span>
                  <span className="mt-0.5 flex justify-between text-xs text-stone-500">
                    <span>Dr {inr(a.debit)}</span><span>Cr {inr(a.credit)}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </aside>

        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto">
              <h2 className="text-lg font-semibold text-brand-900">{l ? `${l.account.code} · ${l.account.name}` : '…'}</h2>
              {l ? (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone="blue">{TYPE_LABEL[l.account.type]}</Badge>
                  <Badge>Normal balance: {SIDE[l.account.normalBalance]}</Badge>
                  <Badge>{REPORT[l.account.reportType]}</Badge>
                </div>
              ) : null}
            </div>
            <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>

          {ledgerQ.loading && !l ? <Loading /> : l ? (
            <>
              <TableWrap>
                <table className="min-w-full">
                  <thead className="bg-brand-50/70">
                    <tr>
                      <th className={th}>Date</th><th className={th}>Entry</th><th className={th}>Description</th>
                      <th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th><th className={`${th} text-right`}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-brand-100 bg-stone-50">
                      <td className={td} colSpan="5">Balance brought forward{from ? ` (before ${fmtDate(from)})` : ''}</td>
                      <td className={`${td} text-right font-semibold`}>{inr(l.opening)}</td>
                    </tr>
                    {l.rows.length === 0 ? (
                      <tr><td colSpan="6" className="px-3 py-6 text-center text-sm text-stone-500">No postings in this period.</td></tr>
                    ) : l.rows.map((r, i) => (
                      <tr key={`${r.entryId}-${i}`} className="border-t border-brand-100">
                        <td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td>
                        <td className={td}><Link className="font-mono text-brand-700 underline" to={`/admin/finance/journal?q=${r.entryNo}`}>#{r.entryNo}</Link></td>
                        <td className={`${td} min-w-[12rem]`}>{r.memo}{r.note ? <span className="block text-xs text-stone-500">{r.note}</span> : null}</td>
                        <td className={`${td} text-right`}>{r.debit ? inr(r.debit) : ''}</td>
                        <td className={`${td} text-right`}>{r.credit ? inr(r.credit) : ''}</td>
                        <td className={`${td} text-right font-medium`}>{inr(r.balance)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold">
                      <td className={td} colSpan="3">Total movement</td>
                      <td className={`${td} text-right`}>{inr(l.totalDebit)}</td>
                      <td className={`${td} text-right`}>{inr(l.totalCredit)}</td>
                      <td className={td}></td>
                    </tr>
                    <tr className="border-t border-brand-200 bg-brand-100/60 font-semibold">
                      <td className={td} colSpan="5">Balance carried forward{to ? ` (at ${fmtDate(to)})` : ''}</td>
                      <td className={`${td} text-right`}>{inr(l.closing)}</td>
                    </tr>
                  </tbody>
                </table>
              </TableWrap>
              <p className="text-xs text-stone-500">Balances are shown on the account’s normal side ({SIDE[l.account.normalBalance].toLowerCase()}). Assets and expenses grow with debits; liabilities, equity and income grow with credits.</p>
            </>
          ) : <Empty>Choose an account.</Empty>}
        </div>
      </div>
    </section>
  );
}
