// One payable in full: the bill, what it was for, and every payment (who, how, cheque date, post month, bank status).
import { useState } from 'react';
import usePermissions from '../../hooks/usePermissions.js';
import { accounting, openDocument } from '../../services/admin/accountingApi.js';
import ReasonDialog from './ReasonDialog.jsx';
import { Badge, Btn, Empty, Field, Loading, Modal, TableWrap, fmtDate, inr, inputCls, td, th, today, useLoad } from './ui.jsx';

const monthName = (m) => (m ? new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
const STATUS = { open: ['Unpaid', 'amber'], partial: ['Part paid', 'blue'], paid: ['Paid', 'green'], void: ['Void', 'red'] };

function Fact({ label, children }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500">{label}</dt>
      <dd className="text-sm text-brand-900">{children || '—'}</dd>
    </div>
  );
}

export default function BillView({ id, onClose, onChanged }) {
  const { can } = usePermissions();
  const q = useLoad(() => accounting.bill(id), [id]);
  const [voiding, setVoiding] = useState(null);
  const [date, setDate] = useState(today());
  const bill = q.data;

  // The void dialog replaces this one while open, so Esc and the backdrop act on one dialog at a time.
  if (voiding) {
    return (
      <ReasonDialog title={`Void payment of ${inr(voiding.amount)}?`} confirm="Void payment" danger ready={Boolean(date)} success="Payment voided. The bill is owed again."
        run={(reason) => accounting.voidPayment(bill._id, voiding._id, { reason, date })} onClose={() => setVoiding(null)} onDone={() => { q.reload(); onChanged?.(); }}>
        <p className="text-sm text-stone-600">{voiding.methodLabel}{voiding.reference ? ` ${voiding.reference}` : ''} to {voiding.payee}, dated {fmtDate(voiding.date)}. The payment is reversed in the books and {bill.billNumber} becomes payable again. Both entries stay on record.</p>
        <Field label="Void date" hint="The reversal is booked on this day."><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </ReasonDialog>
    );
  }

  return (
    <Modal title={bill ? `${bill.billNumber} · ${bill.vendor?.name || ''}` : 'Bill'} onClose={onClose} extraWide>
      {q.loading && !bill ? <Loading /> : !bill ? <Empty>{q.error || 'Could not load.'}</Empty> : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label="Status"><Badge tone={STATUS[bill.status][1]}>{STATUS[bill.status][0]}</Badge></Fact>
            <Fact label="Vendor invoice no.">{bill.vendorInvoiceNo}</Fact>
            <Fact label="Bill date">{fmtDate(bill.billDate)}</Fact>
            <Fact label="Due date">{fmtDate(bill.dueDate)}</Fact>
            <Fact label="Post month">{monthName(bill.postMonth)}</Fact>
            <Fact label="Journal entry">{bill.entryNo ? `#${bill.entryNo}` : ''}</Fact>
            <Fact label="Vendor contact">{[bill.vendor?.phone, bill.vendor?.email].filter(Boolean).join(' · ')}</Fact>
            <Fact label="Vendor GSTIN">{bill.vendor?.gstin}</Fact>
          </dl>

          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Item</th><th className={th}>Account</th><th className={`${th} text-right`}>Qty</th><th className={`${th} text-right`}>Rate</th><th className={`${th} text-right`}>Amount</th></tr></thead>
              <tbody>
                {bill.lines.map((l, i) => (
                  <tr key={i} className="border-t border-brand-100">
                    <td className={td}>{l.description}</td><td className={td}>{l.account} · {l.accountName}</td>
                    <td className={`${td} text-right`}>{l.quantity}</td><td className={`${td} text-right`}>{inr(l.unitCost)}</td>
                    <td className={`${td} text-right`}>{inr(Math.round(l.quantity * l.unitCost * 100) / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="text-right text-sm">Total <b>{inr(bill.total)}</b> · Paid <b>{inr(bill.paid)}</b> · Balance <b>{inr(bill.balance)}</b></p>
          {bill.notes ? <p className="text-sm text-stone-600">Note: {bill.notes}</p> : null}

          <h4 className="text-base font-semibold text-brand-900">Payments</h4>
          {!bill.payments.length ? <Empty>Nothing paid yet.</Empty> : (
            <TableWrap>
              <table className="min-w-full">
                <thead className="bg-brand-50/70"><tr><th className={th}>Paid to</th><th className={th}>Paid by</th><th className={th}>Cheque / ref no.</th><th className={th}>Cheque / payment date</th><th className={th}>Post month</th><th className={`${th} text-right`}>Amount</th><th className={th}>Bank status</th><th className={th}></th></tr></thead>
                <tbody>
                  {bill.payments.map((p) => (
                    <tr key={p._id} className="border-t border-brand-100">
                      <td className={td}>{p.payee}{p.entryNo ? <span className="block text-xs text-stone-500">Entry #{p.entryNo}</span> : null}</td>
                      <td className={td}>{p.methodLabel}</td>
                      <td className={`${td} font-mono text-xs`}>{p.reference || '—'}</td>
                      <td className={`${td} whitespace-nowrap`}>{fmtDate(p.date)}</td>
                      <td className={`${td} whitespace-nowrap`}>{monthName(p.postMonth)}</td>
                      <td className={`${td} text-right ${p.voidedAt ? 'text-stone-400 line-through' : ''}`}>{inr(p.amount)}</td>
                      <td className={td}>
                        {p.voidedAt ? (
                          <><Badge tone="red">Voided {fmtDate(p.voidDate)}</Badge><span className="mt-0.5 block text-xs text-stone-500">{[p.voidReason, p.voidedByName].filter(Boolean).join(' · ')}</span></>
                        ) : p.reconciledIn ? <Badge tone="green">Reconciled {p.reconciledIn}</Badge> : p.method === 'cash' ? <Badge>Cash</Badge> : <Badge tone="amber">Not reconciled</Badge>}
                      </td>
                      <td className={td}>
                        <div className="flex justify-end gap-1.5">
                          {p.documentId ? <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => openDocument(p.documentId).catch(() => null)}>Voucher</Btn> : null}
                          {!p.voidedAt && !p.reconciledIn && can('accounting.void') ? <Btn variant="danger" className="!h-8 !px-2.5 text-xs" onClick={() => { setDate(today()); setVoiding(p); }}>Void</Btn> : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
      )}
    </Modal>
  );
}
