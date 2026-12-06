import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting, errMsg, openDocument } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, Modal, TableWrap, fmtDate, inputCls, td, th, useAction, useLoad } from '../../../components/finance/ui.jsx';

const KIND = {
  purchase_order: ['Purchase order', 'blue'],
  bill: ['Vendor bill', 'amber'],
  customer_invoice: ['Customer invoice', 'green'],
  payment_voucher: ['Payment voucher', 'green'],
  vendor_invoice: ['Vendor invoice', 'amber'],
  receipt: ['Receipt', 'stone'],
  logo: ['Company logo', 'stone'],
  other: ['Other', 'stone']
};
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function Upload({ billId, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState('vendor_invoice');
  const [title, setTitle] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!file) return toast.error('Choose a file first.');
    const form = new FormData();
    form.append('kind', kind);
    form.append('title', title);
    if (billId) {
      form.append('linkedType', 'bill');
      form.append('linkedId', billId);
    }
    form.append('file', file); // the file goes last so the text fields are already parsed
    const r = await act(() => accounting.uploadDocument(form), 'Stored in the finance folder.');
    if (r.ok) onSaved();
  }

  return (
    <Modal title="Upload a receipt or invoice" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="File" hint="PDF, JPG, PNG or WEBP, up to 8 MB">
          <input type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-sm" />
        </Field>
        <Field label="Type">
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="vendor_invoice">Vendor invoice</option>
            <option value="receipt">Receipt</option>
            <option value="other">Other</option>
          </select>
        </Field>
        <Field label="Title"><input maxLength={120} className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Defaults to the file name" /></Field>
        {billId ? <p className="text-xs text-stone-500">It will be attached to this bill.</p> : null}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</Btn></div>
      </form>
    </Modal>
  );
}

export default function DocumentsPage() {
  const { can } = usePermissions();
  const [params] = useSearchParams();
  const billId = params.get('bill') || '';
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState(false);
  const docsQ = useLoad(() => accounting.documents({ kind, q, ...(billId ? { linkedType: 'bill', linkedId: billId } : {}) }), [kind, q, billId]);

  const open = (d, download) => openDocument(d._id, { download }).catch((e) => toast.error(errMsg(e, 'Could not open the file.')));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Documents</h1>
          <p className="text-sm text-stone-600">One folder for every purchase order, payment voucher, invoice and receipt. Private — only people with finance access can open them.</p>
        </div>
        {can('accounting.purchases') ? <Btn onClick={() => setUploading(true)}>+ Upload</Btn> : null}
      </div>
      {billId ? <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">Showing files for one bill. <Link className="font-semibold underline" to="/admin/finance/documents">Show all</Link></p> : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1"><Field label="Search"><input type="search" className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or file name" /></Field></div>
        <Field label="Type">
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="all">All</option>
            {Object.entries(KIND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
      </div>

      {docsQ.loading && !docsQ.data ? <Loading /> : !docsQ.data?.length ? <Empty>No documents.</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70"><tr><th className={th}>Title</th><th className={th}>Type</th><th className={th}>Added</th><th className={th}>Size</th><th className={th}></th></tr></thead>
            <tbody>
              {docsQ.data.map((d) => {
                const [label, tone] = KIND[d.kind] || KIND.other;
                return (
                  <tr key={d._id} className="border-t border-brand-100">
                    <td className={`${td} min-w-[14rem]`}>{d.title}<span className="block text-xs text-stone-500">{d.fileName}{d.generated ? ' · generated' : ' · uploaded'}</span></td>
                    <td className={td}><Badge tone={tone}>{label}</Badge></td>
                    <td className={`${td} whitespace-nowrap`}>{fmtDate(d.createdAt)}</td>
                    <td className={`${td} whitespace-nowrap`}>{size(d.size)}</td>
                    <td className={td}>
                      <div className="flex gap-1.5">
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => open(d, false)}>Open</Btn>
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => open(d, true)}>Download</Btn>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
      {uploading ? <Upload billId={billId} onClose={() => setUploading(false)} onSaved={() => { setUploading(false); docsQ.reload(); }} /> : null}
    </section>
  );
}
