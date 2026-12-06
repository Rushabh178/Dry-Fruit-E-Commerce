import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, downloadInvoiceRegister, errMsg, openInvoice } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, Stat, TableWrap, fmtDate, inr, inputCls, td, th, useLoad } from '../../../components/finance/ui.jsx';

export default function InvoicesPage() {
  const { can } = usePermissions();
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const listQ = useLoad(() => accounting.invoices({ q, from, to, page }), [q, from, to, page]);
  const d = listQ.data;
  const open = (row, download) => openInvoice(row._id, { download }).catch((e) => toast.error(errMsg(e, 'Could not open the invoice.')));
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Customer invoices</h1>
          <p className="text-sm text-stone-600">One invoice for every paid order, issued automatically when the payment goes through and kept here for good.</p>
        </div>
        {can('accounting.reports') ? (
          <Btn variant="ghost" onClick={() => downloadInvoiceRegister({ q, from, to }).catch((e) => toast.error(errMsg(e, 'Could not export.')))}>GST sales register · CSV</Btn>
        ) : null}
      </div>

      {d?.problems?.length ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">{d.problems.length} paid order{d.problems.length > 1 ? 's' : ''} could not be invoiced yet.</p>
          <p className="mt-0.5">{d.problems[0].reason} {can('accounting.settings') ? <Link className="font-semibold underline" to="/admin/finance/settings">Open Business settings</Link> : 'Ask someone with Business settings access to fix it.'} They are invoiced automatically once that is done.</p>
        </div>
      ) : null}

      {d ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Invoiced" value={inr(d.totals.total)} hint={`${d.total} invoice${d.total === 1 ? '' : 's'}`} />
          <Stat label="Taxable value" value={inr(d.totals.taxable)} />
          <Stat label="CGST" value={inr(d.totals.cgst)} />
          <Stat label="SGST" value={inr(d.totals.sgst)} />
          <Stat label="IGST" value={inr(d.totals.igst)} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1"><Field label="Search"><input type="search" className={inputCls} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Invoice no., customer or order" /></Field></div>
        <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
        <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
      </div>

      {listQ.loading && !d ? <Loading /> : !d?.rows.length ? <Empty>No invoices yet.</Empty> : (
        <>
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70">
                <tr><th className={th}>Invoice</th><th className={th}>Date</th><th className={th}>Customer</th><th className={th}>Supply</th><th className={`${th} text-right`}>Taxable</th><th className={`${th} text-right`}>GST</th><th className={`${th} text-right`}>Total</th><th className={th}></th></tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={r._id} className="border-t border-brand-100">
                    <td className={`${td} whitespace-nowrap font-mono text-xs`}>{r.invoiceNo}{r.orderStatus === 'Cancelled' ? <span className="ml-1.5 align-sans"><Badge tone="red">Order cancelled</Badge></span> : null}</td>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(r.issuedAt)}</td>
                    <td className={td}>{r.buyerName}<span className="block text-xs text-stone-500">{r.buyerState}</span></td>
                    <td className={td}>{!r.taxInvoice ? <Badge>No GST</Badge> : r.interState ? <Badge tone="blue">IGST</Badge> : <Badge tone="green">CGST + SGST</Badge>}</td>
                    <td className={`${td} text-right`}>{inr(r.taxable)}</td>
                    <td className={`${td} text-right`}>{inr(r.cgst + r.sgst + r.igst)}</td>
                    <td className={`${td} text-right font-medium`}>{inr(r.total)}</td>
                    <td className={td}>
                      <div className="flex gap-1.5">
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => open(r, false)}>Open</Btn>
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => open(r, true)}>Download</Btn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          {pages > 1 ? (
            <div className="flex items-center justify-between text-sm">
              <Btn variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← Newer</Btn>
              <span className="text-stone-600">Page {page} of {pages}</span>
              <Btn variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Older →</Btn>
            </div>
          ) : null}
          <p className="text-xs text-stone-500">Totals above cover every invoice matching the filters, not just this page. If a customer cancels after an invoice was issued, the invoice is kept and marked here; a credit note is not generated automatically.</p>
        </>
      )}
    </section>
  );
}
