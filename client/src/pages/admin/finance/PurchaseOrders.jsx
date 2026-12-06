import { useState } from 'react';
import { Link } from 'react-router-dom';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, openDocument } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, Modal, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const STATUS = { draft: ['Draft', 'stone'], approved: ['Approved', 'blue'], received: ['Received', 'amber'], billed: ['Billed', 'green'], cancelled: ['Cancelled', 'red'] };
const blankItem = () => ({ description: '', quantity: '', unit: 'kg', unitCost: '' });
const lineTotal = (i) => Math.round(Number(i.quantity || 0) * Number(i.unitCost || 0) * 100) / 100;

function PoForm({ po, vendors, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [vendorId, setVendorId] = useState(po?.vendorId || '');
  const [orderDate, setOrderDate] = useState(po ? String(po.orderDate).slice(0, 10) : today());
  const [expectedDate, setExpectedDate] = useState(po?.expectedDate ? String(po.expectedDate).slice(0, 10) : '');
  const [notes, setNotes] = useState(po?.notes || '');
  const [items, setItems] = useState(po ? po.items.map((i) => ({ ...i })) : [blankItem()]);
  const set = (n, patch) => setItems((xs) => xs.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  const total = items.reduce((s, i) => s + lineTotal(i), 0);

  async function submit(e) {
    e.preventDefault();
    const body = {
      vendorId,
      orderDate,
      expectedDate: expectedDate || null,
      notes,
      items: items.map((i) => ({ ...i, quantity: Number(i.quantity), unitCost: Number(i.unitCost) }))
    };
    const r = await act(() => (po ? accounting.updatePO(po._id, body) : accounting.createPO(body)), po ? 'Purchase order updated.' : 'Purchase order created.');
    if (r.ok) onSaved();
  }

  return (
    <Modal title={po ? `Edit ${po.poNumber}` : 'New purchase order'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Vendor">
            <select required className={inputCls} value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
              <option value="">Choose…</option>
              {vendors.filter((v) => v.isActive !== false).map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
            </select>
          </Field>
          <Field label="Order date"><input type="date" required className={inputCls} value={orderDate} onChange={(e) => setOrderDate(e.target.value)} /></Field>
          <Field label="Expected on"><input type="date" className={inputCls} value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} /></Field>
        </div>
        {!vendors.length ? <p className="text-sm text-amber-700">No vendors yet — add one under <Link className="underline" to="/admin/finance/payables">Payables → Vendors</Link>.</p> : null}
        <div className="space-y-2">
          {items.map((it, n) => (
            <div key={n} className="grid grid-cols-2 gap-2 rounded-xl border border-brand-100 p-2 sm:grid-cols-[1fr_5.5rem_4.5rem_6.5rem_5rem_1.5rem] sm:items-center sm:border-0 sm:p-0">
              <input aria-label={`Item ${n + 1} description`} required placeholder="Item (e.g. Almonds)" className={`${inputCls} col-span-2 sm:col-span-1`} value={it.description} onChange={(e) => set(n, { description: e.target.value })} />
              <input aria-label="Quantity" required type="number" min="0.001" step="any" placeholder="Qty" className={inputCls} value={it.quantity} onChange={(e) => set(n, { quantity: e.target.value })} />
              <input aria-label="Unit" placeholder="Unit" className={inputCls} value={it.unit} onChange={(e) => set(n, { unit: e.target.value })} />
              <input aria-label="Rate" required type="number" min="0" step="0.01" placeholder="Rate ₹" className={inputCls} value={it.unitCost} onChange={(e) => set(n, { unitCost: e.target.value })} />
              <span className="text-right text-sm font-medium">{inr(lineTotal(it))}</span>
              <button type="button" aria-label={`Remove item ${n + 1}`} disabled={items.length <= 1} onClick={() => setItems((xs) => xs.filter((_, i) => i !== n))} className="hidden text-stone-400 hover:text-rose-600 disabled:opacity-30 sm:block">✕</button>
            </div>
          ))}
          <button type="button" onClick={() => setItems((xs) => [...xs, blankItem()])} className="text-sm font-semibold text-brand-700 underline">+ Add item</button>
        </div>
        <Field label="Notes"><textarea rows="2" maxLength={500} className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm outline-none focus:border-brand-500" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-semibold">Total {inr(total)}</p>
          <div className="flex gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy || !vendorId || total <= 0}>{busy ? 'Saving…' : 'Save'}</Btn></div>
        </div>
      </form>
    </Modal>
  );
}

function DocLink({ poId }) {
  const [busy, act] = useAction();
  return (
    <Btn
      variant="ghost"
      className="!h-8 !px-2.5 text-xs"
      disabled={busy}
      onClick={async () => {
        const docs = await accounting.documents({ linkedType: 'purchase_order', linkedId: poId });
        if (docs[0]) await act(() => openDocument(docs[0]._id));
      }}
    >
      PDF
    </Btn>
  );
}

export default function PurchaseOrdersPage() {
  const { can } = usePermissions();
  const canEdit = can('accounting.purchases');
  const [status, setStatus] = useState('all');
  const [form, setForm] = useState(null); // null | 'new' | po
  const [billFor, setBillFor] = useState(null);
  const [busy, act] = useAction();
  const posQ = useLoad(() => accounting.purchaseOrders({ status }), [status]);
  const vendorsQ = useLoad(() => accounting.vendors());

  const run = async (po, action, ok, confirm) => {
    if (confirm && !window.confirm(confirm)) return;
    const r = await act(() => accounting.poAction(po._id, action), ok);
    if (r.ok) posQ.reload();
  };

  async function createBill(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const r = await act(
      () => accounting.poAction(billFor._id, 'bill', { vendorInvoiceNo: f.get('inv'), billDate: f.get('date'), dueDate: f.get('due') || undefined }),
      'Bill created — see Payables.'
    );
    if (r.ok) {
      setBillFor(null);
      posQ.reload();
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Purchase orders</h1>
          <p className="text-sm text-stone-600">Order stock from vendors. Approving creates the PO document; billing it creates the payable.</p>
        </div>
        {canEdit ? <Btn onClick={() => setForm('new')}>+ New purchase order</Btn> : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {['all', ...Object.keys(STATUS)].map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${status === s ? 'border-brand-700 bg-brand-800 text-white' : 'border-brand-200 bg-white text-brand-700'}`}>
            {s === 'all' ? 'All' : STATUS[s][0]}
          </button>
        ))}
      </div>

      {posQ.loading && !posQ.data ? <Loading /> : !posQ.data?.length ? <Empty>No purchase orders.</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70">
              <tr><th className={th}>PO</th><th className={th}>Vendor</th><th className={th}>Ordered</th><th className={th}>Expected</th><th className={`${th} text-right`}>Total</th><th className={th}>Status</th><th className={th}>Actions</th></tr>
            </thead>
            <tbody>
              {posQ.data.map((po) => {
                const [label, tone] = STATUS[po.status];
                return (
                  <tr key={po._id} className="border-t border-brand-100">
                    <td className={`${td} font-mono`}>{po.poNumber}<span className="block font-sans text-xs text-stone-500">{po.items.length} item{po.items.length > 1 ? 's' : ''}</span></td>
                    <td className={td}>{po.vendor?.name || '—'}</td>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(po.orderDate)}</td>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(po.expectedDate)}</td>
                    <td className={`${td} text-right font-medium`}>{inr(po.total)}</td>
                    <td className={td}><Badge tone={tone}>{label}</Badge></td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-1.5">
                        {po.hasDocument ? <DocLink poId={po._id} /> : null}
                        {canEdit && po.status === 'draft' ? (
                          <>
                            <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setForm(po)}>Edit</Btn>
                            <Btn className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={() => run(po, 'approve', 'Approved — PO document saved.')}>Approve</Btn>
                          </>
                        ) : null}
                        {canEdit && po.status === 'approved' ? <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={() => run(po, 'receive', 'Marked received.')}>Mark received</Btn> : null}
                        {canEdit && ['approved', 'received'].includes(po.status) ? <Btn className="!h-8 !px-2.5 text-xs" onClick={() => setBillFor(po)}>Create bill</Btn> : null}
                        {canEdit && ['draft', 'approved'].includes(po.status) ? <Btn variant="danger" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={() => run(po, 'cancel', 'Purchase order cancelled.', `Cancel ${po.poNumber}?`)}>Cancel</Btn> : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}

      {form ? <PoForm po={form === 'new' ? null : form} vendors={vendorsQ.data || []} onClose={() => setForm(null)} onSaved={() => { setForm(null); posQ.reload(); }} /> : null}
      {billFor ? (
        <Modal title={`Create bill for ${billFor.poNumber}`} onClose={() => setBillFor(null)}>
          <form onSubmit={createBill} className="space-y-3">
            <p className="text-sm text-stone-600">Bill total {inr(billFor.total)} to {billFor.vendor?.name}. The stock is added to Inventory and the amount to Accounts Payable.</p>
            <Field label="Vendor's invoice number"><input name="inv" className={inputCls} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bill date"><input name="date" type="date" required defaultValue={today()} className={inputCls} /></Field>
              <Field label="Due date" hint="Blank = 30 days"><input name="due" type="date" className={inputCls} /></Field>
            </div>
            <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => setBillFor(null)}>Cancel</Btn><Btn type="submit" disabled={busy}>Create bill</Btn></div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}
