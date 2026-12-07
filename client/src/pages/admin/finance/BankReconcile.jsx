import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ReconReport from '../../../components/finance/ReconReport.jsx';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, Modal, TableWrap, fmtDate, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const money = (v) => Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const paise = (v) => Math.round(Number(v || 0) * 100);
const noZero = (p) => (p / 100 === 0 ? 0 : p / 100);

const TYPE_LABEL = { deposit: 'Deposit', check: 'Check', other: 'Journal' };

const ITEM_KINDS = [
  ['all', 'All transactions'],
  ['deposit', 'Deposits'],
  ['check', 'Checks'],
  ['other', 'Other items (journal entries)'],
  ['bank', 'Bank recon items'],
  ['book', 'Book recon items']
];

/** The same sums the server makes, so the totals move the moment a line is ticked. */
function calc({ items, glBalance, cleared, statement, bankItems, bookItems }) {
  const open = items.filter((i) => !cleared.has(i.key));
  const done = items.filter((i) => cleared.has(i.key));
  const sum = (rows, type) => rows.filter((r) => r.type === type).reduce((s, r) => s + paise(r.amount), 0);
  const bank = bankItems.reduce((s, i) => s + paise(i.amount), 0);
  const book = bookItems.reduce((s, i) => s + paise(i.amount), 0);
  const transit = sum(open, 'deposit');
  const outstanding = -sum(open, 'check');
  const other = sum(open, 'other');
  const reconciledGL = paise(glBalance) + book;
  const reconciledStatement = paise(statement) + transit - outstanding + other + bank;
  const difference = reconciledStatement - reconciledGL;
  return {
    glBalance, bookItemsTotal: noZero(book), reconciledGL: noZero(reconciledGL),
    statementBalance: Number(statement) || 0, depositsInTransit: noZero(transit), outstandingChecks: noZero(outstanding),
    otherItems: noZero(other), bankItemsTotal: noZero(bank), reconciledStatement: noZero(reconciledStatement),
    difference: noZero(difference), balanced: difference === 0,
    totals: { deposits: noZero(sum(done, 'deposit')), checks: noZero(-sum(done, 'check')), other: noZero(sum(done, 'other')), bank: noZero(bank), book: noZero(book) }
  };
}

// ── small building blocks in the Voyager style ──
function Panel({ title, children }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-brand-200 bg-white">
      <h2 className="bg-brand-800 px-4 py-2 text-sm font-semibold tracking-wide text-white">{title}</h2>
      <div className="space-y-1.5 p-3">{children}</div>
    </div>
  );
}
function Row({ label, value, bold, mark, children }) {
  return (
    <div className="grid grid-cols-[1fr_9.5rem] items-center gap-2 text-sm">
      <span className={bold ? 'font-bold text-brand-900' : 'text-stone-700'}>{label}</span>
      {children || <span className={`rounded-md px-2 py-1 text-right tabular-nums ${mark ? 'bg-amber-200 font-semibold' : 'bg-stone-100'} ${bold ? 'font-bold' : ''}`}>{typeof value === 'number' ? money(value) : value}</span>}
    </div>
  );
}

// ── start a reconciliation / see the earlier ones ──
function StartForm({ accounts, onOpen }) {
  const [busy, act] = useAction();
  const [account, setAccount] = useState('');
  const [closingDate, setClosingDate] = useState(today());
  const [balance, setBalance] = useState('');
  const [number, setNumber] = useState('');
  const picked = accounts.find((a) => a.code === account);
  useEffect(() => { if (!account && accounts.length) setAccount(accounts.find((a) => a.code === '1010')?.code || accounts[0].code); }, [accounts, account]);

  // With a reconciliation in progress, the boxes show its figures and can be corrected here.
  const draft = picked?.draft;
  const saved = draft ? { closingDate: String(draft.closingDate).slice(0, 10), balance: String(draft.statementBalance), number: draft.bankAccountNumber } : null;
  useEffect(() => {
    setClosingDate(saved ? saved.closingDate : today());
    setBalance(saved ? saved.balance : '');
    setNumber(saved ? saved.number : '');
  }, [account, saved?.closingDate, saved?.balance, saved?.number]);
  const changed = Boolean(saved) && (closingDate !== saved.closingDate || balance !== saved.balance || number !== saved.number);

  async function submit(e) {
    e.preventDefault();
    if (picked?.draftId) {
      if (changed) {
        const r = await act(() => accounting.reconSave(picked.draftId, { closingDate, statementBalance: balance, bankAccountNumber: number }), 'Saved.');
        if (!r.ok) return;
      }
      return onOpen(picked.draftId);
    }
    const r = await act(() => accounting.reconStart({ account, closingDate, statementBalance: balance, bankAccountNumber: number }));
    if (r.ok) onOpen(r.result._id);
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4">
      <h2 className="text-base font-semibold text-brand-900">Start a bank reconciliation</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Account">
          <select className={inputCls} value={account} onChange={(e) => setAccount(e.target.value)}>
            {accounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
          </select>
        </Field>
        <Field label="Statement closing day"><input type="date" required className={inputCls} value={closingDate} onChange={(e) => setClosingDate(e.target.value)} /></Field>
        <Field label="Balance per bank statement" hint="Can be changed until you post."><input type="number" step="0.01" required className={inputCls} value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="0.00" /></Field>
        <Field label="Bank account no. (optional)"><input maxLength={40} className={inputCls} value={number} onChange={(e) => setNumber(e.target.value)} placeholder="e.g. last 4 digits" /></Field>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-600">
          {picked ? <>Ledger balance now <b>{money(picked.balance)}</b>. {picked.lastClosingDate ? <>Last reconciled to {fmtDate(picked.lastClosingDate)} ({picked.lastNumber}).</> : 'Never reconciled.'}</> : null}
          {picked?.draftId ? <span className="ml-1 font-semibold text-amber-800">A reconciliation is already in progress for this account.</span> : null}
        </p>
        <Btn type="submit" disabled={busy || !account || balance === '' || !closingDate}>{picked?.draftId ? (changed ? 'Save changes and continue' : 'Continue the one in progress') : busy ? 'Starting…' : 'Start'}</Btn>
      </div>
    </form>
  );
}

function History({ rows, onOpen, onReport }) {
  if (!rows.length) return <Empty>No reconciliations yet. Start one above; posted reconciliations are kept here with their reports.</Empty>;
  return (
    <TableWrap>
      <table className="min-w-full">
        <thead className="bg-brand-50/70"><tr><th className={th}>No.</th><th className={th}>Account</th><th className={th}>Closing day</th><th className={`${th} text-right`}>Statement balance</th><th className={th}>Status</th><th className={th}>Posted</th><th className={th}></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r._id} className="border-t border-brand-100">
              <td className={`${td} font-mono text-xs`}>{r.number}</td>
              <td className={td}>{r.accountName}<span className="block text-xs text-stone-500">{r.account}{r.bankAccountNumber ? ` · ${r.bankAccountNumber}` : ''}</span></td>
              <td className={`${td} whitespace-nowrap`}>{fmtDate(r.closingDate)}</td>
              <td className={`${td} text-right tabular-nums`}>{money(r.statementBalance)}</td>
              <td className={td}>{r.status === 'posted' ? <Badge tone="green">Posted</Badge> : <Badge tone="amber">In progress</Badge>}</td>
              <td className={`${td} whitespace-nowrap`}>{r.postedAt ? fmtDate(r.postedAt) : '—'}</td>
              <td className={td}>
                <div className="flex gap-1.5">
                  <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => onOpen(r._id)}>{r.status === 'posted' ? 'View' : 'Continue'}</Btn>
                  <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => onReport(r._id)}>Report</Btn>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

// ── the Adjust dialog: bank fees and interest (book side) or bank errors (statement side) ──
function AdjustForm({ accounts, closingDate, onClose, onAdd }) {
  const [side, setSide] = useState('book');
  const [direction, setDirection] = useState('out');
  const [memo, setMemo] = useState('');
  const [amount, setAmount] = useState('');
  const [offset, setOffset] = useState('5380');
  const [date, setDate] = useState(String(closingDate).slice(0, 10));
  const eligible = accounts.filter((a) => a.isActive !== false && !['1000', '1010', '1100'].includes(a.code));
  useEffect(() => { setOffset(direction === 'out' ? '5380' : '4200'); }, [direction]);
  const valid = memo.trim() && Number(amount) > 0 && (side === 'bank' || offset);

  function submit(e) {
    e.preventDefault();
    const signed = (direction === 'out' ? -1 : 1) * Number(amount);
    onAdd(side, side === 'book' ? { memo: memo.trim(), amount: signed, offsetAccount: offset, date } : { memo: memo.trim(), amount: signed });
    onClose();
  }
  return (
    <Modal title="Adjust" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="What kind of adjustment?">
          <select className={inputCls} value={side} onChange={(e) => setSide(e.target.value)}>
            <option value="book">Book reconciling item: the bank has it, our books do not (fee, interest…)</option>
            <option value="bank">Bank reconciling item: a mistake on the bank’s side</option>
          </select>
        </Field>
        <p className="rounded-xl bg-stone-50 p-2.5 text-xs text-stone-600">
          {side === 'book' ? 'A journal entry is posted to the ledger when you post the reconciliation, so the books catch up with the bank.' : 'Nothing is posted to the ledger. The amount only corrects the statement side until the bank fixes its error.'}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={side === 'book' ? 'Effect on the bank account' : 'Effect on the statement balance'}>
            <select className={inputCls} value={direction} onChange={(e) => setDirection(e.target.value)}>
              <option value="out">{side === 'book' ? 'Money went out (bank charge)' : 'Reduces the statement balance'}</option>
              <option value="in">{side === 'book' ? 'Money came in (interest)' : 'Increases the statement balance'}</option>
            </select>
          </Field>
          <Field label="Amount"><input type="number" min="0.01" step="0.01" required className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        </div>
        <Field label="Description"><input required maxLength={200} className={inputCls} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder={side === 'book' ? 'e.g. Monthly account fee' : 'e.g. Bank debited us twice'} /></Field>
        {side === 'book' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Other side of the entry">
              <select className={inputCls} value={offset} onChange={(e) => setOffset(e.target.value)}>
                {eligible.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
              </select>
            </Field>
            <Field label="Entry date"><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          </div>
        ) : null}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={!valid}>Add</Btn></div>
      </form>
    </Modal>
  );
}

// ── the reconcile screen ──
function Reconcile({ id, onBack }) {
  const { can } = usePermissions();
  const recQ = useLoad(() => accounting.reconGet(id), [id]);
  const accountsQ = useLoad(() => accounting.accounts());
  const [busy, act] = useAction();
  const rec = recQ.data;
  const editable = Boolean(rec) && !rec.readOnly && can('accounting.reconcile', 'accounting.journal');

  const [cleared, setCleared] = useState(new Set());
  const [bankItems, setBankItems] = useState([]);
  const [bookItems, setBookItems] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [kind, setKind] = useState('all');
  const [report, setReport] = useState(false);
  const [field, setField] = useState('number');
  const [needle, setNeedle] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [help, setHelp] = useState(false);

  // Load the saved state into the working copy whenever the server sends a fresh one, except while there are
  // unsaved changes (a live update from another screen must not wipe what is being ticked).
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!rec || dirtyRef.current) return;
    setCleared(new Set(rec.items.filter((i) => i.cleared).map((i) => i.key)));
    setBankItems(rec.bankItems || []);
    setBookItems(rec.bookItems || []);
    setDirty(false);
  }, [rec]);

  const items = useMemo(() => rec?.items || [], [rec]);
  const live = useMemo(() => (rec && !rec.readOnly ? calc({ items, glBalance: rec.summary.glBalance, cleared, statement: rec.statementBalance, bankItems, bookItems }) : rec?.summary), [rec, items, cleared, bankItems, bookItems]);

  const shown = useMemo(() => {
    if (kind === 'bank' || kind === 'book') return [];
    const n = needle.trim().toLowerCase();
    return items.filter((i) => {
      if (kind !== 'all' && i.type !== kind) return false;
      if (!n) return true;
      if (field === 'number') return !Number.isFinite(Number(n)) || i.entryNo >= Number(n);
      if (field === 'amount') return !Number.isFinite(Number(n)) || Math.abs(i.amount) >= Number(n);
      return `${i.memo} ${i.party || ''} ${i.reference || ''}`.toLowerCase().includes(n);
    });
  }, [items, kind, field, needle]);

  const touch = (fn) => { fn(); setDirty(true); };
  const flip = (key) => touch(() => setCleared((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; }));
  const selectAll = (on) => touch(() => setCleared((s) => { const n = new Set(s); shown.forEach((i) => (on ? n.add(i.key) : n.delete(i.key))); return n; }));
  const addAdjustment = (side, item) => touch(() => { if (side === 'book') setBookItems((l) => [...l, item]); else setBankItems((l) => [...l, item]); setKind(side); });
  const removeItem = (side, index) => touch(() => (side === 'book' ? setBookItems((l) => l.filter((_, n) => n !== index)) : setBankItems((l) => l.filter((_, n) => n !== index))));

  const payload = () => ({ cleared: [...cleared], bankItems, bookItems });
  const save = async () => {
    const r = await act(() => accounting.reconSave(id, payload()), 'Saved.');
    if (r.ok) {
      dirtyRef.current = false;
      setDirty(false);
      recQ.reload();
    }
    return r.ok;
  };
  async function print() {
    if (editable && dirty && !(await save())) return;
    setReport(true);
  }
  async function postIt() {
    if (!window.confirm(`Post reconciliation ${rec.number}?\n\n${bookItems.length ? `${bookItems.length} journal entr${bookItems.length === 1 ? 'y' : 'ies'} will be posted for the book adjustments. ` : ''}The ticked lines are settled. After that it cannot be modified unless it is unposted from the Toolbox.`)) return;
    if (dirty && !(await save())) return;
    const r = await act(() => accounting.reconPost(id), 'Reconciliation posted.');
    if (r.ok) {
      dirtyRef.current = false;
      setDirty(false);
      recQ.reload();
    }
  }
  async function discard() {
    if (!window.confirm(`Discard reconciliation ${rec.number}? Nothing has been posted, so nothing in the ledger changes.`)) return;
    const r = await act(() => accounting.reconDiscard(id), 'Discarded.');
    if (r.ok) onBack();
  }

  if (recQ.loading && !rec) return <Loading />;
  if (!rec) return <Empty>{recQ.error || 'Reconciliation not found.'}</Empty>;
  const s = live;
  const listRows = rec.readOnly ? items : shown;
  const adjustRows = kind === 'bank' ? bankItems : kind === 'book' ? bookItems : null;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="text-sm font-semibold text-brand-700 underline">← All reconciliations</button>
          <h1 className="text-2xl font-semibold text-brand-900">Bank Reconcile <span className="font-mono text-base text-stone-500">{rec.number}</span></h1>
          {rec.status === 'posted' ? <Badge tone="green">Posted {fmtDate(rec.postedAt)}</Badge> : <Badge tone="amber">{dirty ? 'Unsaved changes' : 'In progress'}</Badge>}
        </div>
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => setHelp((h) => !h)}>Help</Btn>
        </div>
      </div>

      {help ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
          <p className="font-semibold">How to reconcile</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>This screen only shows the figures. To change the closing day or the statement balance before posting, go to All reconciliations, change them at the top and continue.</li>
            <li>Tick every line that appears on the statement. Ticked lines add to Item Totals. Lines you leave unticked stay as deposits in transit or outstanding checks.</li>
            <li>Online payments appear one by one. If the bank paid several in one amount after taking a fee, tick all of them and add the fee with Adjust.</li>
            <li>Use Adjust for anything the bank has that the books do not (fees, interest) or for a bank mistake.</li>
            <li>When the Difference is 0.00, Post. A posted reconciliation cannot be modified; to reopen it, use Toolbox → Unpost reconciliation.</li>
          </ol>
        </div>
      ) : null}

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="GL Information">
          <Row label="G/L Account" value={`${rec.account} · ${rec.accountName}`} />
          <Row label="Bank Account Number" value={rec.bankAccountNumber || '—'} />
          <Row label="Closing Day" value={fmtDate(rec.closingDate)} />
          <Row label="G/L Balance" value={s.glBalance} mark />
          <Row label="+/- Book Reconciling Items" value={s.bookItemsTotal} />
          <Row label="Reconciled G/L Balance" value={s.reconciledGL} />
          <Row label="Difference" value={s.difference} bold mark={!s.balanced} />
        </Panel>
        <Panel title="Bank Information">
          <Row label="Balance Per Bank Statement" value={s.statementBalance} />
          <Row label="+ Deposits in Transit" value={s.depositsInTransit} />
          <Row label="- Outstanding Checks" value={s.outstandingChecks} />
          <Row label="+/- Other Items" value={s.otherItems} />
          <Row label="+/- Bank Reconciling Items" value={s.bankItemsTotal} />
          <Row label="Reconciled Statement Balance" value={s.reconciledStatement} />
        </Panel>
        <Panel title="Item Totals">
          <Row label="Deposits" value={s.totals.deposits} />
          <Row label="Checks" value={s.totals.checks} />
          <Row label="Other Items" value={s.totals.other} />
          <Row label="Bank Recon Items" value={s.totals.bank} />
          <Row label="Book Recon Items" value={s.totals.book} />
        </Panel>
      </div>

      <div className="overflow-hidden rounded-2xl border border-brand-200 bg-white">
        <h2 className="bg-brand-800 px-4 py-2 text-sm font-semibold tracking-wide text-white">Bank Reconciliation Details</h2>
        <div className="grid gap-3 p-3 md:grid-cols-[1fr_9rem]">
          <div className="min-w-0 space-y-3">
            {rec.readOnly ? (
              <>
                <p className="text-sm text-stone-600">Posted, so nothing here can be modified. To reopen it, use Toolbox → Unpost reconciliation. Ticked lines were cleared against the statement; the rest are outstanding at the closing day.</p>
                {rec.postedFigures ? <p className="rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900">The books changed after this was posted. The figures show them as they are now. G/L balance when posted: {money(rec.postedFigures.glBalance)}.</p> : null}
              </>
            ) : (
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Item">
                  <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
                    {ITEM_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </Field>
                {adjustRows ? null : (
                  <>
                    <Field label="Search">
                      <div className="flex gap-1.5">
                        <select aria-label="Search by" className={`${inputCls} !w-36`} value={field} onChange={(e) => setField(e.target.value)}>
                          <option value="number">Number (&gt;=)</option>
                          <option value="amount">Amount (&gt;=)</option>
                          <option value="memo">Memo contains</option>
                        </select>
                        <input className={`${inputCls} !w-40`} value={needle} onChange={(e) => setNeedle(e.target.value)} />
                      </div>
                    </Field>
                    <Btn variant="ghost" onClick={() => setNeedle('')}>Refresh</Btn>
                  </>
                )}
              </div>
            )}

            {rec.readOnly ? (
              <TableWrap>
                <table className="min-w-full">
                  <thead className="bg-brand-50/70"><tr><th className={th}>Number</th><th className={th}>Date</th><th className={th}>Memo</th><th className={th}>Type</th><th className={`${th} text-right`}>Amount</th><th className={th}>Clear?</th></tr></thead>
                  <tbody>
                    {listRows.map((i) => (
                      <tr key={i.key} className="border-t border-brand-100">
                        <td className={`${td} font-mono text-xs`}>{i.entryNo}</td><td className={`${td} whitespace-nowrap`}>{fmtDate(i.date)}</td><td className={td}>{i.memo}</td>
                        <td className={td}>{i.type}</td><td className={`${td} text-right tabular-nums`}>{money(Math.abs(i.amount))}</td>
                        <td className={td}>{i.cleared ? <Badge tone="green">Cleared</Badge> : <Badge tone="amber">Outstanding</Badge>}</td>
                      </tr>
                    ))}
                    {[...bookItems.map((b) => ({ ...b, side: 'Book' })), ...bankItems.map((b) => ({ ...b, side: 'Bank' }))].map((b, n) => (
                      <tr key={`a${n}`} className="border-t border-brand-100"><td className={td}></td><td className={td}>{b.date ? fmtDate(b.date) : ''}</td><td className={td}>{b.memo}</td><td className={td}>{b.side} recon</td><td className={`${td} text-right tabular-nums`}>{money(b.amount)}</td><td className={td}><Badge tone="blue">Adjustment</Badge></td></tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : adjustRows ? (
              adjustRows.length ? (
                <TableWrap>
                  <table className="min-w-full">
                    <thead className="bg-brand-50/70"><tr><th className={th}>Memo</th>{kind === 'book' ? <th className={th}>Account</th> : null}<th className={`${th} text-right`}>Amount</th><th className={th}></th></tr></thead>
                    <tbody>
                      {adjustRows.map((a, n) => (
                        <tr key={n} className="border-t border-brand-100">
                          <td className={td}>{a.memo}</td>{kind === 'book' ? <td className={td}>{a.offsetAccount}</td> : null}
                          <td className={`${td} text-right tabular-nums`}>{money(a.amount)}</td>
                          <td className={td}>{editable ? <button type="button" onClick={() => removeItem(kind, n)} className="text-xs font-semibold text-rose-700 underline">Remove</button> : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              ) : <Empty>No {kind === 'book' ? 'book' : 'bank'} reconciling items. Use Adjust to add one.</Empty>
            ) : shown.length ? (
              <TableWrap>
                <table className="min-w-full">
                  <thead className="bg-brand-50/70"><tr><th className={th}>Number</th><th className={th}>Date</th><th className={th}>Type</th><th className={th}>Memo</th><th className={`${th} text-right`}>Amount</th><th className={th}>Clear?</th></tr></thead>
                  <tbody>
                    {shown.map((i) => (
                      <tr key={i.key} onClick={editable ? () => flip(i.key) : undefined} className={`border-t border-brand-100 ${editable ? 'cursor-pointer hover:bg-brand-50/40' : ''} ${cleared.has(i.key) ? 'bg-emerald-50/60' : ''}`}>
                        <td className={`${td} font-mono text-xs`}>{i.entryNo}</td>
                        <td className={`${td} whitespace-nowrap`}>{fmtDate(i.date)}</td>
                        <td className={td}>{TYPE_LABEL[i.type]}</td>
                        <td className={td}>{i.memo}{i.reference || i.party ? <span className="block text-xs text-stone-500">{[i.party, i.reference].filter(Boolean).join(' · ')}</span> : null}</td>
                        <td className={`${td} text-right tabular-nums`}>{money(Math.abs(i.amount))}{i.type === 'other' ? <span className="ml-1 text-xs text-stone-500">{i.amount < 0 ? 'Cr' : 'Dr'}</span> : null}</td>
                        <td className={td}><input type="checkbox" aria-label={`Clear ${i.memo}`} disabled={!editable} checked={cleared.has(i.key)} onChange={() => flip(i.key)} onClick={(e) => e.stopPropagation()} className="h-4 w-4 accent-emerald-700" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : <Empty>No {kind === 'all' ? 'transactions' : ITEM_KINDS.find(([k]) => k === kind)?.[1].toLowerCase()} to match{needle ? ' for this search' : ''}.</Empty>}
            {editable && rec.laterCount ? <p className="text-xs text-amber-800">{rec.laterCount} transaction{rec.laterCount === 1 ? ' is' : 's are'} dated after the closing day, so not listed here.</p> : null}
          </div>

          <div className="flex flex-row flex-wrap gap-2 md:flex-col">
            {editable && !adjustRows ? <><Btn variant="ghost" onClick={() => selectAll(true)}>Select All</Btn><Btn variant="ghost" onClick={() => selectAll(false)}>Unselect All</Btn></> : null}
            <Btn variant="ghost" onClick={print}>Print</Btn>
            {editable ? (
              <>
                <Btn variant="ghost" onClick={() => setAdjusting(true)}>Adjust</Btn>
                <Btn variant="ghost" disabled={busy || !dirty} onClick={save}>Save</Btn>
                <Btn disabled={busy || !s.balanced} onClick={postIt} title={s.balanced ? '' : 'The difference must be 0.00 before you can post.'}>Post</Btn>
                <Btn variant="danger" disabled={busy} onClick={discard}>Discard</Btn>
              </>
            ) : null}
          </div>
        </div>
        {editable && !s.balanced ? <p className="border-t border-brand-100 bg-amber-50 px-4 py-2 text-sm text-amber-900">Difference {money(s.difference)}. Keep ticking lines or add adjustments until it is 0.00; then Post becomes available.</p> : null}
        {editable && s.balanced ? <p className="border-t border-brand-100 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">✓ The statement and the ledger agree. {dirty ? 'Save or Post to keep your work.' : 'Ready to post.'}</p> : null}
      </div>

      {report ? <ReconReport id={id} onClose={() => setReport(false)} /> : null}
      {adjusting ? <AdjustForm accounts={accountsQ.data || []} closingDate={rec.closingDate} onClose={() => setAdjusting(false)} onAdd={addAdjustment} /> : null}
    </section>
  );
}

export default function BankReconcilePage() {
  const { can } = usePermissions();
  const [params, setParams] = useSearchParams();
  const id = params.get('id') || '';
  const accountsQ = useLoad(() => accounting.reconAccounts(), [id]);
  const listQ = useLoad(() => accounting.reconList(), [id]);
  const open = (rid) => setParams(rid ? { id: rid } : {});
  const [report, setReport] = useState('');

  if (id) return <Reconcile id={id} onBack={() => open('')} />;
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-900">Bank reconciliation</h1>
        <p className="text-sm text-stone-600">Match the ledger’s bank account to the bank statement. Posted reconciliations are kept here; their reports follow the books.</p>
      </div>
      {can('accounting.reconcile', 'accounting.journal') && accountsQ.data ? <StartForm accounts={accountsQ.data} onOpen={open} /> : null}
      <h2 className="text-base font-semibold text-brand-900">Previous reconciliations</h2>
      {listQ.loading && !listQ.data ? <Loading /> : <History rows={listQ.data || []} onOpen={open} onReport={setReport} />}
      {report ? <ReconReport id={report} onClose={() => setReport('')} /> : null}
    </section>
  );
}
