import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, Modal, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const SOURCE = {
  manual: ['Manual', 'blue'], sale: ['Sale', 'green'], refund: ['Refund', 'amber'], bill: ['Vendor bill', 'stone'],
  bill_payment: ['Bill payment', 'stone'], reversal: ['Reversal', 'red'], opening: ['Opening', 'blue']
};
const BOOKS = {
  auto: ['Automatic', 'Accrual book always; cash book only when cash or bank moves'],
  both: ['Both books', 'Counted in full in the accrual and the cash book'],
  accrual: ['Accrual book only', 'Left out of the cash book, even if money moves'],
  cash: ['Cash book only', 'Left out of the accrual book']
};
const BOOK_BADGE = { both: ['Both books', 'green'], accrual: ['Accrual only', 'blue'], cash: ['Cash only', 'amber'] };
const blankLine = () => ({ account: '', debit: '', credit: '' });

function EntryForm({ accounts, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [date, setDate] = useState(today());
  const [memo, setMemo] = useState('');
  const [books, setBooks] = useState('auto');
  const [lines, setLines] = useState([blankLine(), blankLine()]);
  const debit = lines.reduce((s, l) => s + Math.round(Number(l.debit || 0) * 100), 0);
  const credit = lines.reduce((s, l) => s + Math.round(Number(l.credit || 0) * 100), 0);
  const balanced = debit > 0 && debit === credit;
  const set = (i, patch) => setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)));

  async function submit(e) {
    e.preventDefault();
    const clean = lines.filter((l) => l.account && (Number(l.debit) || Number(l.credit)));
    const r = await act(() => accounting.postEntry({ date, memo, books, lines: clean.map((l) => ({ account: l.account, debit: Number(l.debit) || 0, credit: Number(l.credit) || 0 })) }), 'Entry posted.');
    if (r.ok) onSaved();
  }

  return (
    <Modal title="New journal entry" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Field label="Date"><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Description"><input required maxLength={300} className={inputCls} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="e.g. Razorpay settlement to bank" /></Field>
        </div>
        <Field label="Which books?">
          <select className={inputCls} value={books} onChange={(e) => setBooks(e.target.value)}>
            {Object.entries(BOOKS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <span className="mt-1 block text-xs text-stone-500">{BOOKS[books][1]}.</span>
        </Field>
        <div className="space-y-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-brand-100 p-2 sm:grid-cols-[1fr_8rem_8rem_2rem] sm:border-0 sm:p-0">
              <select aria-label={`Line ${i + 1} account`} className={`${inputCls} col-span-2 sm:col-span-1`} value={l.account} onChange={(e) => set(i, { account: e.target.value })}>
                <option value="">Choose account…</option>
                {accounts.filter((a) => a.isActive !== false).map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
              </select>
              <input aria-label={`Line ${i + 1} debit`} type="number" min="0" step="0.01" placeholder="Debit" className={inputCls} value={l.debit} onChange={(e) => set(i, { debit: e.target.value, credit: e.target.value ? '' : l.credit })} />
              <input aria-label={`Line ${i + 1} credit`} type="number" min="0" step="0.01" placeholder="Credit" className={inputCls} value={l.credit} onChange={(e) => set(i, { credit: e.target.value, debit: e.target.value ? '' : l.debit })} />
              <button type="button" aria-label={`Remove line ${i + 1}`} disabled={lines.length <= 2} onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))} className="hidden text-stone-400 hover:text-rose-600 disabled:opacity-30 sm:block">✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setLines((ls) => [...ls, blankLine()])} className="text-sm font-semibold text-brand-700 underline">+ Add line</button>
        </div>
        <div className={`flex flex-wrap justify-between gap-2 rounded-xl px-3 py-2 text-sm ${balanced ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
          <span>Debits {inr(debit / 100)} · Credits {inr(credit / 100)}</span>
          <span>{balanced ? '✓ Balanced' : debit || credit ? `Out by ${inr(Math.abs(debit - credit) / 100)}` : 'Enter amounts'}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn type="submit" disabled={busy || !balanced || !memo.trim()}>{busy ? 'Posting…' : 'Post entry'}</Btn>
        </div>
      </form>
    </Modal>
  );
}

export default function JournalPage() {
  const { can } = usePermissions();
  const canPost = can('accounting.journal');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [source, setSource] = useState('all');
  const [bookFilter, setBookFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, act] = useAction();
  const accountsQ = useLoad(() => accounting.accounts());
  const listQ = useLoad(() => accounting.journal({ q, sourceType: source, books: bookFilter, from, to, page }), [q, source, bookFilter, from, to, page]);
  const names = useMemo(() => Object.fromEntries((accountsQ.data || []).map((a) => [a.code, a.name])), [accountsQ.data]);
  const data = listQ.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  async function reverse(entry) {
    const reason = window.prompt(`Reverse entry #${entry.entryNo}?\nThis posts the opposite entry today; the original stays in the history.\n\nReason:`);
    if (reason === null) return;
    await act(() => accounting.reverseEntry(entry._id, reason), 'Entry reversed.');
    listQ.reload();
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Journal</h1>
          <p className="text-sm text-stone-600">Every entry in the books, newest first. Mistakes are reversed; changing a date or deleting is done in the Toolbox.</p>
        </div>
        {canPost ? <Btn onClick={() => setCreating(true)}>+ New entry</Btn> : null}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1"><Field label="Search"><input type="search" className={inputCls} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); setParams(e.target.value ? { q: e.target.value } : {}, { replace: true }); }} placeholder="Entry no., description, account…" /></Field></div>
        <Field label="Type">
          <select className={inputCls} value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            <option value="all">All</option>
            {Object.entries(SOURCE).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </Field>
        <Field label="Books">
          <select className={inputCls} value={bookFilter} onChange={(e) => { setBookFilter(e.target.value); setPage(1); }}>
            <option value="all">All</option>
            <option value="accrual">Accrual book</option>
            <option value="cash">Cash book</option>
          </select>
        </Field>
        <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
        <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
      </div>

      {listQ.loading && !data ? <Loading /> : !data?.rows.length ? <Empty>No entries match.</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70"><tr><th className={th}>#</th><th className={th}>Date</th><th className={th}>Description</th><th className={th}>Type</th><th className={`${th} text-right`}>Amount</th><th className={th}></th></tr></thead>
            <tbody>
              {data.rows.map((e) => {
                const [label, tone] = SOURCE[e.sourceType] || [e.sourceType, 'stone'];
                const reversible = canPost && ['manual', 'opening'].includes(e.sourceType) && !e.reversedBy && !e.reversalOf;
                return (
                  <FragmentRow key={e._id}>
                    <tr className="cursor-pointer border-t border-brand-100 hover:bg-brand-50/40" onClick={() => setOpen(open === e._id ? '' : e._id)}>
                      <td className={`${td} font-mono`}>{e.entryNo}</td>
                      <td className={`${td} whitespace-nowrap`}>{fmtDate(e.date)}</td>
                      <td className={`${td} min-w-[14rem]`}>{e.memo}{e.reversedBy ? <span className="ml-2"><Badge tone="red">Reversed</Badge></span> : null}{BOOK_BADGE[e.books] ? <span className="ml-2"><Badge tone={BOOK_BADGE[e.books][1]}>{BOOK_BADGE[e.books][0]}</Badge></span> : null}</td>
                      <td className={td}><Badge tone={tone}>{label}</Badge></td>
                      <td className={`${td} text-right font-medium`}>{inr(e.total)}</td>
                      <td className={`${td} text-right`}>{reversible ? <button type="button" disabled={busy} onClick={(ev) => { ev.stopPropagation(); reverse(e); }} className="text-xs font-semibold text-rose-700 underline">Reverse</button> : null}</td>
                    </tr>
                    {open === e._id ? (
                      <tr className="bg-stone-50">
                        <td colSpan="6" className="px-3 py-2">
                          <table className="w-full text-xs">
                            <tbody>
                              {e.lines.map((l, i) => (
                                <tr key={i}>
                                  <td className="py-0.5 pr-2 font-mono">{l.account}</td>
                                  <td className="py-0.5 pr-2">{names[l.account] || '(unknown account)'}</td>
                                  <td className="py-0.5 pr-2 text-right">{l.debit ? `Dr ${inr(l.debit)}` : ''}</td>
                                  <td className="py-0.5 text-right">{l.credit ? `Cr ${inr(l.credit)}` : ''}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    ) : null}
                  </FragmentRow>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2 text-sm">
          <Btn variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Btn>
          <span className="text-stone-600">Page {page} of {pages}</span>
          <Btn variant="ghost" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Btn>
        </div>
      ) : null}

      {creating ? <EntryForm accounts={accountsQ.data || []} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); listQ.reload(); accountsQ.reload(); }} /> : null}
    </section>
  );
}

// A keyed wrapper so a table row and its detail row can be returned together.
function FragmentRow({ children }) {
  return <>{children}</>;
}
