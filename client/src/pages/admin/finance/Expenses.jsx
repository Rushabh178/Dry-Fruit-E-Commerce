import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Card, Empty, Field, Loading, Modal, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const monthNow = () => today().slice(0, 7);
const monthText = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const lastDay = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`;
};
const STATUS = { open: ['Unpaid', 'amber'], partial: ['Part paid', 'blue'], paid: ['Paid', 'green'], void: ['Void', 'red'] };

function Vendors({ vendors, value, onChange }) {
  return (
    <select required className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose…</option>
      {vendors.filter((v) => v.isActive !== false).map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
    </select>
  );
}

function ExpenseForm({ vendors, categories, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [f, setF] = useState({ account: categories[0]?.code || '', vendorId: '', description: '', amount: '', date: today(), paidNow: true, method: 'bank', reference: '', dueDate: '', vendorInvoiceNo: '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  async function submit(e) {
    e.preventDefault();
    const r = await act(() => accounting.recordExpense({ ...f, amount: Number(f.amount), dueDate: f.dueDate || undefined }), f.paidNow ? 'Expense recorded and paid.' : 'Expense recorded as a bill to pay.');
    if (r.ok) onSaved();
  }
  return (
    <Modal title="Record an expense" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="What kind of cost">
          <select required className={inputCls} value={f.account} onChange={set('account')}>{categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        </Field>
        <Field label="Paid to" hint={vendors.length ? '' : 'No payees yet — add one under Payables → Vendors.'}><Vendors vendors={vendors} value={f.vendorId} onChange={(v) => setF((x) => ({ ...x, vendorId: v }))} /></Field>
        <Field label="Details"><input className={inputCls} maxLength={200} placeholder="e.g. Warehouse rent, November" value={f.description} onChange={set('description')} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" className={inputCls} value={f.amount} onChange={set('amount')} /></Field>
          <Field label="Date"><input required type="date" className={inputCls} value={f.date} onChange={set('date')} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-stone-700"><input type="checkbox" checked={f.paidNow} onChange={set('paidNow')} /> Already paid</label>
        {f.paidNow ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Paid from"><select className={inputCls} value={f.method} onChange={set('method')}><option value="bank">Bank</option><option value="cash">Cash in hand</option></select></Field>
            <Field label="Reference"><input className={inputCls} maxLength={80} value={f.reference} onChange={set('reference')} /></Field>
          </div>
        ) : (
          <Field label="Due date" hint="Blank = 7 days. It then waits in Payables until you pay it."><input type="date" className={inputCls} value={f.dueDate} onChange={set('dueDate')} /></Field>
        )}
        <Field label="Their invoice / bill no. (optional)"><input className={inputCls} maxLength={60} value={f.vendorInvoiceNo} onChange={set('vendorInvoiceNo')} /></Field>
        <p className="text-xs text-stone-500">To keep the bill itself on file, attach it from Payables once this is recorded.</p>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>Save expense</Btn></div>
      </form>
    </Modal>
  );
}

function RecurringForm({ item, vendors, categories, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [f, setF] = useState(item ? { ...item } : { title: '', vendorId: '', account: categories[0]?.code || '', amount: '', dayOfMonth: 1, startMonth: monthNow(), notes: '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    const r = await act(() => accounting.saveRecurring(item?._id, { ...f, amount: Number(f.amount), dayOfMonth: Number(f.dayOfMonth) }), 'Saved.');
    if (r.ok) onSaved();
  }
  return (
    <Modal title={item ? 'Edit monthly cost' : 'Add a monthly cost'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Name"><input required className={inputCls} maxLength={80} placeholder="Warehouse rent, Hosting, Internet…" value={f.title} onChange={set('title')} /></Field>
        <Field label="Paid to"><Vendors vendors={vendors} value={f.vendorId} onChange={(v) => setF((x) => ({ ...x, vendorId: v }))} /></Field>
        <Field label="Kind of cost"><select required className={inputCls} value={f.account} onChange={set('account')}>{categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" className={inputCls} value={f.amount} onChange={set('amount')} /></Field>
          <Field label="Due day"><input required type="number" min="1" max="28" className={inputCls} value={f.dayOfMonth} onChange={set('dayOfMonth')} /></Field>
          <Field label="Starts"><input type="month" className={inputCls} value={f.startMonth} onChange={set('startMonth')} /></Field>
        </div>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}

export default function ExpensesPage() {
  const { can } = usePermissions();
  const canWrite = can('accounting.purchases');
  const [month, setMonth] = useState(monthNow());
  const [busy, act] = useAction();
  const accountsQ = useLoad(() => accounting.accounts());
  const vendorsQ = useLoad(() => accounting.vendors());
  const recurringQ = useLoad(() => accounting.recurring());
  const billsQ = useLoad(() => accounting.bills({ kind: 'expense' }));
  const plQ = useLoad(() => accounting.profitLoss({ from: `${month}-01`, to: lastDay(month) }), [month]);
  const [form, setForm] = useState(false);
  const [repeat, setRepeat] = useState(null);

  const expenseAccounts = useMemo(() => (accountsQ.data || []).filter((a) => a.type === 'expense' && a.isActive !== false), [accountsQ.data]);
  const vendors = vendorsQ.data || [];
  const refresh = () => { recurringQ.reload(); billsQ.reload(); plQ.reload(); };
  const bills = (billsQ.data || []).filter((b) => b.status !== 'void').sort((a, b) => new Date(b.billDate) - new Date(a.billDate)).slice(0, 25);
  const pl = plQ.data;

  async function generate() {
    const r = await act(() => accounting.generateRecurring(month));
    if (!r.ok) return;
    const { created, skipped, failed } = r.result;
    if (created.length) toast.success(`${created.length} bill${created.length > 1 ? 's' : ''} created for ${monthText(month)}.`);
    else if (!failed.length) toast(skipped ? 'This month is already billed.' : 'Nothing to bill — add a monthly cost first.');
    failed.forEach((x) => toast.error(`${x.title}: ${x.error}`));
    refresh();
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Running costs</h1>
          <p className="text-sm text-stone-600">Rent, electricity, hosting, internet, repairs — anything it costs to run the business. Each one is a bill, so it also shows in Payables, the ledger and the reports.</p>
        </div>
        {canWrite ? <Btn onClick={() => setForm(true)} disabled={!expenseAccounts.length}>+ Record an expense</Btn> : null}
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-brand-900">Where the money went · {monthText(month)}</h2>
          <Field label="Month"><input type="month" className={inputCls} value={month} max={monthNow()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field>
        </div>
        {plQ.loading && !pl ? <Loading /> : !pl?.expenses.items.length ? <Empty>No costs booked in this month.</Empty> : (
          <table className="w-full text-sm">
            <tbody>
              {pl.expenses.items.map((i) => (
                <tr key={i.code} className="border-b border-brand-50"><td className="py-1.5">{i.name}</td><td className="py-1.5 text-right">{inr(i.amount)}</td></tr>
              ))}
              <tr className="font-semibold"><td className="pt-2">Total costs</td><td className="pt-2 text-right">{inr(pl.expenses.total)}</td></tr>
            </tbody>
          </table>
        )}
        <p className="mt-2 text-xs text-stone-500">Accrual book. Salaries come from <Link className="underline" to="/admin/finance/payroll">Payroll</Link>; stock purchases are inventory, not a running cost.</p>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-brand-900">Monthly costs</h2>
            <p className="text-xs text-stone-500">Costs that come every month. One click creates {monthText(month)}’s bills; doing it twice never doubles them.</p>
          </div>
          {canWrite ? (
            <div className="flex gap-2">
              <Btn variant="ghost" onClick={() => setRepeat({})} disabled={!expenseAccounts.length}>+ Add monthly cost</Btn>
              <Btn disabled={busy || !(recurringQ.data || []).some((r) => r.isActive)} onClick={generate}>Create {monthText(month)} bills</Btn>
            </div>
          ) : null}
        </div>
        {recurringQ.loading && !recurringQ.data ? <Loading /> : !recurringQ.data?.length ? <Empty>No monthly costs set up. Add rent, hosting or internet once and bill it in one click each month.</Empty> : (
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Cost</th><th className={th}>Paid to</th><th className={`${th} text-right`}>Amount</th><th className={th}>Due day</th><th className={th}>This month</th><th className={th}></th></tr></thead>
              <tbody>
                {recurringQ.data.map((r) => (
                  <tr key={r._id} className="border-t border-brand-100">
                    <td className={td}>{r.title}{!r.isActive ? <span className="ml-1.5"><Badge>Paused</Badge></span> : null}<span className="block text-xs text-stone-500">{(accountsQ.data || []).find((a) => a.code === r.account)?.name}</span></td>
                    <td className={td}>{r.vendorName}</td>
                    <td className={`${td} text-right`}>{inr(r.amount)}</td>
                    <td className={td}>{r.dayOfMonth}</td>
                    <td className={td}>{!r.isActive ? '—' : r.billedThisMonth ? <Badge tone="green">Billed</Badge> : <Badge tone="amber">Not billed</Badge>}</td>
                    <td className={td}>
                      {canWrite ? (
                        <div className="flex gap-1.5">
                          <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setRepeat(r)}>Edit</Btn>
                          <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={async () => { const x = await act(() => accounting.saveRecurring(r._id, { ...r, isActive: !r.isActive }), r.isActive ? 'Paused.' : 'Resumed.'); if (x.ok) refresh(); }}>{r.isActive ? 'Pause' : 'Resume'}</Btn>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-brand-900">Recent running-cost bills</h2>
          <Link className="text-sm font-semibold text-brand-700 underline" to="/admin/finance/payables">Open Payables</Link>
        </div>
        {billsQ.loading && !billsQ.data ? <Loading /> : !bills.length ? <Empty>No running-cost bills yet.</Empty> : (
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Bill</th><th className={th}>Paid to</th><th className={th}>For</th><th className={th}>Date</th><th className={`${th} text-right`}>Amount</th><th className={th}>Status</th></tr></thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b._id} className="border-t border-brand-100">
                    <td className={`${td} font-mono text-xs`}>{b.billNumber}</td>
                    <td className={td}>{b.vendorName}</td>
                    <td className={td}>{b.lines[0]?.description}{b.lines.length > 1 ? ` +${b.lines.length - 1}` : ''}</td>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(b.billDate)}</td>
                    <td className={`${td} text-right`}>{inr(b.total)}</td>
                    <td className={td}><Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {form ? <ExpenseForm vendors={vendors} categories={expenseAccounts} onClose={() => setForm(false)} onSaved={() => { setForm(false); refresh(); }} /> : null}
      {repeat ? <RecurringForm item={repeat._id ? repeat : null} vendors={vendors} categories={expenseAccounts} onClose={() => setRepeat(null)} onSaved={() => { setRepeat(null); refresh(); }} /> : null}
    </section>
  );
}
