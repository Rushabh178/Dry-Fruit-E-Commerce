import { useState } from 'react';
import { Link } from 'react-router-dom';
import BillView from '../../../components/finance/BillView.jsx';
import ReasonDialog from '../../../components/finance/ReasonDialog.jsx';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, openDocument } from '../../../services/admin/accountingApi.js';
import { Upload } from './Documents.jsx';
import { Badge, Btn, Card, Empty, Field, Loading, Modal, Stat, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const STATUS = { open: ['Unpaid', 'amber'], partial: ['Part paid', 'blue'], paid: ['Paid', 'green'], void: ['Void', 'red'] };
const blankLine = () => ({ description: '', quantity: '', unitCost: '', account: '1200' });

function BillForm({ vendors, accounts, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [vendorId, setVendorId] = useState('');
  const [inv, setInv] = useState('');
  const [billDate, setBillDate] = useState(today());
  const [dueDate, setDueDate] = useState('');
  const [lines, setLines] = useState([blankLine()]);
  const [invoiceFile, setInvoiceFile] = useState(null);
  const costAccounts = accounts.filter((a) => ['asset', 'expense'].includes(a.type) && a.isActive !== false);
  const set = (n, p) => setLines((xs) => xs.map((x, i) => (i === n ? { ...x, ...p } : x)));
  const total = lines.reduce((s, l) => s + Math.round(Number(l.quantity || 0) * Number(l.unitCost || 0) * 100) / 100, 0);

  async function submit(e) {
    e.preventDefault();
    const r = await act(
      () => accounting.createBill({ vendorId, vendorInvoiceNo: inv, billDate, dueDate: dueDate || undefined, lines: lines.map((l) => ({ ...l, quantity: Number(l.quantity), unitCost: Number(l.unitCost) })) }),
      'Bill recorded.'
    );
    if (!r.ok) return;
    // The vendor's own invoice goes on file with the bill, in the same finance folder.
    if (invoiceFile) {
      const form = new FormData();
      form.append('kind', 'vendor_invoice');
      form.append('title', `Vendor invoice ${inv || r.result.billNumber}`);
      form.append('linkedType', 'bill');
      form.append('linkedId', r.result._id);
      form.append('file', invoiceFile);
      await act(() => accounting.uploadDocument(form), 'Vendor invoice filed with the bill.');
    }
    onSaved();
  }

  return (
    <Modal title="New vendor bill" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Vendor">
            <select required className={inputCls} value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">Choose…</option>
              {vendors.filter((v) => v.isActive !== false).map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Vendor's invoice no."><input className={inputCls} value={inv} onChange={(e) => setInv(e.target.value)} /></Field>
          <Field label="Bill date"><input type="date" required className={inputCls} value={billDate} onChange={(e) => setBillDate(e.target.value)} /></Field>
          <Field label="Due date" hint="Blank = 30 days"><input type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
        </div>
        <div className="space-y-2">
          {lines.map((l, n) => (
            <div key={n} className="grid grid-cols-2 gap-2 rounded-xl border border-brand-100 p-2 sm:grid-cols-[1fr_5rem_6.5rem_11rem_1.5rem] sm:items-center sm:border-0 sm:p-0">
              <input aria-label="Description" required placeholder="What was bought" className={`${inputCls} col-span-2 sm:col-span-1`} value={l.description} onChange={(e) => set(n, { description: e.target.value })} />
              <input aria-label="Quantity" required type="number" min="0.001" step="any" placeholder="Qty" className={inputCls} value={l.quantity} onChange={(e) => set(n, { quantity: e.target.value })} />
              <input aria-label="Cost each" required type="number" min="0" step="0.01" placeholder="Cost ₹" className={inputCls} value={l.unitCost} onChange={(e) => set(n, { unitCost: e.target.value })} />
              <select aria-label="Goes to account" className={`${inputCls} col-span-2 sm:col-span-1`} value={l.account} onChange={(e) => set(n, { account: e.target.value })}>
                {costAccounts.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
              </select>
              <button type="button" aria-label={`Remove line ${n + 1}`} disabled={lines.length <= 1} onClick={() => setLines((xs) => xs.filter((_, i) => i !== n))} className="hidden text-stone-400 hover:text-rose-600 disabled:opacity-30 sm:block">✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setLines((xs) => [...xs, blankLine()])} className="text-sm font-semibold text-brand-700 underline">+ Add line</button>
        </div>
        <Field label="Vendor's invoice (optional)" hint="Attach the invoice or receipt the vendor gave you — PDF, JPG, PNG or WEBP, up to 8 MB. You can also add it later from the bill.">
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)} className="block w-full text-sm" />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-semibold">Total {inr(total)}</p>
          <div className="flex gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy || !vendorId || total <= 0}>{busy ? 'Saving…' : 'Record bill'}</Btn></div>
        </div>
      </form>
    </Modal>
  );
}

function PayForm({ bill, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [amount, setAmount] = useState(String(bill.balance));
  const [method, setMethod] = useState('bank');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [payee, setPayee] = useState(bill.vendorName);
  const [postMonth, setPostMonth] = useState('');
  const month = postMonth || date.slice(0, 7); // follows the date until someone picks another month
  const cheque = method === 'cheque';

  async function submit(e) {
    e.preventDefault();
    const r = await act(() => accounting.payBill(bill._id, { amount: Number(amount), method, date, reference, payee, postMonth: month }), (res) => res?.warning || 'Payment recorded and voucher saved.');
    if (r.ok) onSaved();
  }

  return (
    <Modal title={`Pay ${bill.billNumber}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-stone-600">{bill.vendorName} · balance due {inr(bill.balance)}</p>
        <Field label="Paid to"><input required maxLength={120} className={inputCls} value={payee} onChange={(e) => setPayee(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount paid"><input type="number" required min="0.01" max={bill.balance} step="0.01" className={inputCls} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Paid by"><select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}><option value="bank">Bank transfer</option><option value="cheque">Cheque</option><option value="upi">UPI</option><option value="card">Card</option><option value="cash">Cash in hand</option></select></Field>
          <Field label={cheque ? 'Cheque date' : 'Payment date'}><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Post month" hint="The month it is booked in."><input type="month" required className={inputCls} value={month} onChange={(e) => setPostMonth(e.target.value)} /></Field>
        </div>
        <Field label={cheque ? 'Cheque no.' : 'Reference (UTR / transaction no.)'}><input required={cheque} maxLength={80} className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy || !(Number(amount) > 0)}>{busy ? 'Recording…' : 'Record payment'}</Btn></div>
      </form>
    </Modal>
  );
}

function VendorForm({ vendor, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [f, setF] = useState({ name: '', contact: '', phone: '', email: '', gstin: '', address: '', ...(vendor || {}) });
  const bind = (k) => ({ value: f[k] || '', onChange: (e) => setF((x) => ({ ...x, [k]: e.target.value })), className: inputCls });

  async function submit(e) {
    e.preventDefault();
    const r = await act(() => accounting.saveVendor(vendor?._id, f), 'Vendor saved.');
    if (r.ok) onSaved();
  }

  return (
    <Modal title={vendor ? 'Edit vendor' : 'New vendor'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Name"><input required {...bind('name')} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Contact person"><input {...bind('contact')} /></Field><Field label="Phone"><input {...bind('phone')} /></Field></div>
        <Field label="Email"><input type="email" {...bind('email')} /></Field>
        <Field label="GSTIN" hint="15 characters, optional"><input maxLength={15} {...bind('gstin')} /></Field>
        <Field label="Address"><input {...bind('address')} /></Field>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Btn></div>
      </form>
    </Modal>
  );
}

export default function PayablesPage() {
  const { can } = usePermissions();
  const canEdit = can('accounting.purchases');
  const [tab, setTab] = useState('bills');
  const [status, setStatus] = useState('all');
  const [modal, setModal] = useState(null); // {type:'bill'|'pay'|'vendor', ...}
  const [, act] = useAction();
  const billsQ = useLoad(() => accounting.bills({ status }), [status]);
  const vendorsQ = useLoad(() => accounting.vendors());
  const accountsQ = useLoad(() => accounting.accounts());
  const agingQ = useLoad(() => accounting.aging());
  const done = () => {
    setModal(null);
    billsQ.reload();
    vendorsQ.reload();
    agingQ.reload();
  };

  const aging = agingQ.data;
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Payables</h1>
          <p className="text-sm text-stone-600">What you owe vendors, what you have paid, and the vouchers.</p>
        </div>
        {canEdit ? (tab === 'vendors' ? <Btn onClick={() => setModal({ type: 'vendor' })}>+ New vendor</Btn> : <Btn onClick={() => setModal({ type: 'bill' })}>+ New bill</Btn>) : null}
      </div>

      {aging ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Total owed" value={inr(aging.total)} />
          <Stat label="Not yet due" value={inr(aging.buckets.current)} />
          <Stat label="Overdue" value={inr(aging.total - aging.buckets.current)} tone={aging.total - aging.buckets.current ? 'text-rose-700' : 'text-brand-900'} />
          <Stat label="Over 60 days" value={inr(aging.buckets.d61_90 + aging.buckets.d90plus)} />
        </div>
      ) : null}

      <div className="flex gap-1.5">
        {[['bills', 'Bills'], ['vendors', 'Vendors']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)} className={`rounded-xl px-3 py-2 text-sm ${tab === k ? 'bg-brand-800 font-semibold text-white' : 'border border-brand-200 bg-white text-brand-700'}`}>{l}</button>
        ))}
      </div>

      {tab === 'bills' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {['all', ...Object.keys(STATUS)].map((s) => (
              <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status === s ? 'border-brand-700 bg-brand-800 text-white' : 'border-brand-200 bg-white text-brand-700'}`}>{s === 'all' ? 'All' : STATUS[s][0]}</button>
            ))}
          </div>
          {billsQ.loading && !billsQ.data ? <Loading /> : !billsQ.data?.length ? <Empty>No bills.</Empty> : (
            <TableWrap>
              <table className="min-w-full">
                <thead className="bg-brand-50/70">
                  <tr><th className={th}>Bill</th><th className={th}>Vendor</th><th className={th}>Due</th><th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>Balance</th><th className={th}>Status</th><th className={th}>Actions</th></tr>
                </thead>
                <tbody>
                  {billsQ.data.map((b) => {
                    const [label, tone] = STATUS[b.status];
                    return (
                      <tr key={b._id} className="border-t border-brand-100 align-top">
                        <td className={`${td} font-mono`}><button type="button" className="font-semibold text-brand-700 underline" onClick={() => setModal({ type: 'view', bill: b })}>{b.billNumber}</button>{b.vendorInvoiceNo ? <span className="block font-sans text-xs text-stone-500">Inv {b.vendorInvoiceNo}</span> : null}
                          {b.status !== 'void' ? (b.vendorInvoiceCount ? <span className="mt-1 block font-sans"><Badge tone="green">Invoice on file{b.vendorInvoiceCount > 1 ? ` (${b.vendorInvoiceCount})` : ''}</Badge></span> : <span className="mt-1 block font-sans"><Badge tone="amber">No vendor invoice</Badge></span>) : null}
                        </td>
                        <td className={td}>{b.vendorName}</td>
                        <td className={`${td} whitespace-nowrap`}>{fmtDate(b.dueDate)}{b.overdue ? <span className="ml-1"><Badge tone="red">Overdue</Badge></span> : null}</td>
                        <td className={`${td} text-right`}>{inr(b.total)}</td>
                        <td className={`${td} text-right font-medium`}>{inr(b.balance)}</td>
                        <td className={td}><Badge tone={tone}>{label}</Badge></td>
                        <td className={td}>
                          <div className="flex flex-wrap gap-1.5">
                            {canEdit && ['open', 'partial'].includes(b.status) ? <Btn className="!h-8 !px-2.5 text-xs" onClick={() => setModal({ type: 'pay', bill: b })}>Pay</Btn> : null}
                            <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setModal({ type: 'view', bill: b })}>View</Btn>
                            {can('accounting.purchases', 'accounting.void') && b.status === 'open' ? <Btn variant="danger" className="!h-8 !px-2.5 text-xs" onClick={() => setModal({ type: 'void', bill: b })}>Void</Btn> : null}
                            {b.vendorInvoiceDocId ? <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => openDocument(b.vendorInvoiceDocId).catch(() => null)}>View invoice</Btn> : null}
                            {canEdit && b.status !== 'void' ? <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setModal({ type: 'invoice', bill: b })}>{b.vendorInvoiceCount ? 'Add another' : 'Upload invoice'}</Btn> : null}
                            <Link to={`/admin/finance/documents?bill=${b._id}`} className="inline-flex h-8 items-center rounded-xl border border-brand-200 px-2.5 text-xs font-semibold text-brand-800">Files</Link>
                          </div>
                          {b.payments?.length ? (
                            <ul className="mt-1.5 space-y-0.5 text-xs text-stone-500">
                              {b.payments.map((p) => (
                                <li key={p._id} className={p.voidedAt ? 'line-through' : ''}>
                                  {fmtDate(p.date)} · {inr(p.amount)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}
                                  {p.documentId ? <button type="button" className="ml-1 font-semibold text-brand-700 underline" onClick={() => openDocument(p.documentId).catch(() => null)}>voucher</button> : null}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </>
      ) : vendorsQ.loading && !vendorsQ.data ? <Loading /> : !vendorsQ.data?.length ? <Empty>No vendors yet.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {vendorsQ.data.map((v) => (
            <Card key={v._id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-brand-900">{v.name}</p>
                  <p className="text-xs text-stone-500">{[v.contact, v.phone, v.email].filter(Boolean).join(' · ') || 'No contact details'}</p>
                  {v.gstin ? <p className="text-xs text-stone-500">GSTIN {v.gstin}</p> : null}
                </div>
                {v.isActive === false ? <Badge tone="red">Inactive</Badge> : null}
              </div>
              {canEdit ? (
                <div className="mt-2 flex gap-2">
                  <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setModal({ type: 'vendor', vendor: v })}>Edit</Btn>
                  <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={async () => { const r = await act(() => accounting.saveVendor(v._id, { ...v, isActive: v.isActive === false }), 'Vendor updated.'); if (r.ok) vendorsQ.reload(); }}>
                    {v.isActive === false ? 'Reactivate' : 'Deactivate'}
                  </Btn>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}

      {modal?.type === 'bill' ? <BillForm vendors={vendorsQ.data || []} accounts={accountsQ.data || []} onClose={() => setModal(null)} onSaved={done} /> : null}
      {modal?.type === 'invoice' ? <Upload billId={modal.bill._id} onClose={() => setModal(null)} onSaved={done} /> : null}
      {modal?.type === 'pay' ? <PayForm bill={modal.bill} onClose={() => setModal(null)} onSaved={done} /> : null}
      {modal?.type === 'view' ? <BillView id={modal.bill._id} onClose={() => setModal(null)} onChanged={() => { billsQ.reload(); agingQ.reload(); }} /> : null}
      {modal?.type === 'void' ? (
        <ReasonDialog title={`Void ${modal.bill.billNumber}?`} confirm="Void bill" danger success="Bill voided." run={(reason) => accounting.voidBill(modal.bill._id, reason)} onClose={() => setModal(null)} onDone={done}>
          <p className="text-sm text-stone-600">{modal.bill.vendorName} · {inr(modal.bill.total)}. Its ledger entry is reversed. The bill stays on record as void.</p>
        </ReasonDialog>
      ) : null}
      {modal?.type === 'vendor' ? <VendorForm vendor={modal.vendor} onClose={() => setModal(null)} onSaved={done} /> : null}
    </section>
  );
}
