import { useState } from 'react';
import ReasonDialog from '../../../components/finance/ReasonDialog.jsx';
import UnpostDialog from '../../../components/finance/UnpostDialog.jsx';
import { TYPE } from '../../../components/finance/AccountTransactions.jsx';
import usePermissions from '../../../hooks/usePermissions.js';
import { accounting } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Empty, Field, Loading, TableWrap, fmtDate, inr, inputCls, td, th, useLoad } from '../../../components/finance/ui.jsx';

const small = '!h-8 !px-2.5 text-xs';
const ACTION = { date_changed: ['Date changed', 'blue'], deleted: ['Deleted', 'red'], unposted: ['Unposted', 'amber'], voided: ['Voided', 'red'] };

function Transactions() {
  const { can } = usePermissions();
  const [q, setQ] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [moving, setMoving] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [date, setDate] = useState('');
  const list = useLoad(() => accounting.toolboxTransactions({ q, from, to, page }), [q, from, to, page]);
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const also = (row) => (row.alsoEntries.length ? <p className="text-sm text-stone-600">Entry {row.alsoEntries.map((n) => `#${n}`).join(', ')} belongs to the same online payment and is treated the same way.</p> : null);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1"><Field label="Search"><input type="search" className={inputCls} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Entry no., description, amount, account…" /></Field></div>
        <Field label="From"><input type="date" className={inputCls} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field>
        <Field label="To"><input type="date" className={inputCls} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field>
      </div>

      {list.loading && !data ? <Loading /> : !data?.rows.length ? <Empty>{list.error || 'No transactions match.'}</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70"><tr><th className={th}>#</th><th className={th}>Date</th><th className={th}>Description</th><th className={th}>Type</th><th className={`${th} text-right`}>Amount</th><th className={th}></th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r._id} className="border-t border-brand-100">
                  <td className={`${td} font-mono`}>{r.entryNo}</td>
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td>
                  <td className={`${td} min-w-[14rem]`}>{r.memo}{!r.lockedBy && r.keepReason && can('accounting.delete') ? <span className="block text-xs text-stone-500">{r.keepReason}</span> : null}</td>
                  <td className={`${td} whitespace-nowrap`}>{TYPE[r.sourceType] || r.sourceType}</td>
                  <td className={`${td} text-right tabular-nums`}>{inr(r.total)}</td>
                  <td className={td}>
                    {r.lockedBy ? <Badge tone="green">Locked by {r.lockedBy}</Badge> : (
                      <div className="flex justify-end gap-1.5">
                        {can('accounting.redate') ? <Btn variant="ghost" className={small} onClick={() => { setDate(String(r.date).slice(0, 10)); setMoving(r); }}>Change date</Btn> : null}
                        {can('accounting.delete') && !r.keepReason ? <Btn variant="danger" className={small} onClick={() => setRemoving(r)}>Delete</Btn> : null}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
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

      {moving ? (
        <ReasonDialog title={`Change date of #${moving.entryNo}`} confirm="Change date" success="Date changed." ready={Boolean(date) && date !== String(moving.date).slice(0, 10)} run={(reason) => accounting.toolboxRedate(moving._id, { date, reason })} onClose={() => setMoving(null)} onDone={list.reload}>
          <p className="text-sm text-stone-600">{moving.memo} · {inr(moving.total)} · now {fmtDate(moving.date)}</p>
          {also(moving)}
          <Field label="New date" hint="Changes the date in the books. A customer invoice keeps its own date."><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </ReasonDialog>
      ) : null}
      {removing ? (
        <ReasonDialog title={`Delete #${removing.entryNo}?`} confirm="Delete" danger success={(r) => `Deleted. ${r?.note || ''}`.trim()} run={(reason) => accounting.toolboxDelete(removing._id, reason)} onClose={() => setRemoving(null)} onDone={list.reload}>
          <p className="text-sm text-stone-600">{removing.memo} · {inr(removing.total)} · {fmtDate(removing.date)}</p>
          {also(removing)}
          <p className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-800">
            It leaves every report and reconciliation, and there is no undo button.
            {['bill_payment', 'salary_payment'].includes(removing.sourceType) ? ' The bill or payslip it paid becomes unpaid again.' : ''}
            {['sale', 'refund', 'gateway_transfer'].includes(removing.sourceType) ? ' The order and the money at Razorpay are not changed: only delete it if it should not be in the books, such as a test payment.' : ''}
          </p>
        </ReasonDialog>
      ) : null}
    </div>
  );
}

function Reconciliations() {
  const list = useLoad(() => accounting.reconList());
  const [rec, setRec] = useState(null);
  const posted = (list.data || []).filter((r) => r.status === 'posted');
  if (list.loading && !list.data) return <Loading />;
  if (!posted.length) return <Empty>{list.error || 'No posted reconciliations.'}</Empty>;
  return (
    <>
      <TableWrap>
        <table className="min-w-full">
          <thead className="bg-brand-50/70"><tr><th className={th}>No.</th><th className={th}>Account</th><th className={th}>Closing day</th><th className={`${th} text-right`}>Statement balance</th><th className={th}>Posted</th><th className={th}></th></tr></thead>
          <tbody>
            {posted.map((r) => (
              <tr key={r._id} className="border-t border-brand-100">
                <td className={`${td} font-mono text-xs`}>{r.number}</td>
                <td className={td}>{r.account} · {r.accountName}</td>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(r.closingDate)}</td>
                <td className={`${td} text-right tabular-nums`}>{inr(r.statementBalance)}</td>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(r.postedAt)}</td>
                <td className={`${td} text-right`}>{r.canUnpost ? <Btn variant="danger" className={small} onClick={() => setRec(r)}>Unpost</Btn> : <span className="text-xs text-stone-500">Unpost or discard the newer one first</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      {rec ? <UnpostDialog rec={rec} onClose={() => setRec(null)} onDone={list.reload} /> : null}
    </>
  );
}

const change = (h) => {
  if (h.action === 'date_changed') return `${fmtDate(h.before?.date)} → ${fmtDate(h.after?.date)}`;
  if (h.action === 'voided') return `${inr(h.before?.amount)} dated ${fmtDate(h.before?.date)}`;
  if (h.action === 'deleted') return [`${inr(h.before?.total)} dated ${fmtDate(h.before?.date)}`, h.after?.note].filter(Boolean).join('. ');
  return `Was posted ${fmtDate(h.before?.postedAt)}${h.before?.postedByName ? ` by ${h.before.postedByName}` : ''}, statement balance ${inr(h.before?.statementBalance)}`;
};

function History() {
  const list = useLoad(() => accounting.toolboxHistory());
  if (list.loading && !list.data) return <Loading />;
  if (!list.data?.length) return <Empty>{list.error || 'Nothing has been changed yet.'}</Empty>;
  return (
    <TableWrap>
      <table className="min-w-full">
        <thead className="bg-brand-50/70"><tr><th className={th}>When</th><th className={th}>Who</th><th className={th}>Action</th><th className={th}>Item</th><th className={th}>Change</th><th className={th}>Reason</th></tr></thead>
        <tbody>
          {list.data.map((h) => (
            <tr key={h._id} className="border-t border-brand-100">
              <td className={`${td} whitespace-nowrap`}>{new Date(h.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
              <td className={`${td} whitespace-nowrap`}>{h.userName}</td>
              <td className={td}><Badge tone={ACTION[h.action]?.[1]}>{ACTION[h.action]?.[0] || h.action}</Badge></td>
              <td className={`${td} min-w-[12rem]`}><span className="font-mono text-xs">{h.ref}</span> {h.description}</td>
              <td className={`${td} min-w-[12rem]`}>{change(h)}</td>
              <td className={`${td} min-w-[10rem]`}>{h.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export default function ToolboxPage() {
  const { can } = usePermissions();
  const tools = [
    can('accounting.redate', 'accounting.delete') && ['transactions', 'Transactions', Transactions],
    can('accounting.unpost') && ['unpost', 'Unpost reconciliation', Reconciliations],
    can('accounting.audit') && ['history', 'Change history', History]
  ].filter(Boolean);
  const [picked, setPicked] = useState('');
  const current = tools.find(([key]) => key === picked) || tools[0];
  if (!current) return null;
  const Tool = current[2];
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-900">Toolbox</h1>
        <p className="text-sm text-stone-600">Corrections that change the books. Each needs its own permission and a reason, and is recorded with your name.</p>
      </div>
      <div role="tablist" className="flex flex-wrap gap-1.5">
        {tools.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={key === current[0]} onClick={() => setPicked(key)} className={`rounded-xl px-3 py-2 text-sm font-semibold ${key === current[0] ? 'bg-brand-800 text-white' : 'border border-brand-200 bg-white text-brand-800 hover:bg-brand-50'}`}>{label}</button>
        ))}
      </div>
      <Tool />
    </section>
  );
}
