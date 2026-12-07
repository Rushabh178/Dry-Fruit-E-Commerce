// The bank reconciliation report on screen. The server sends the same rows it prints to PDF.
import toast from 'react-hot-toast';
import { accounting, errMsg, openReconReport } from '../../services/admin/accountingApi.js';
import ReportSheet, { rc, rh, rn } from './ReportSheet.jsx';
import { Btn, Empty, Loading, Modal, fmtDate, useLoad } from './ui.jsx';

// Unlike the statements, a reconciliation prints 0.00 so that nil figures are explicit.
const amount = (v) => {
  if (typeof v !== 'number') return v;
  const text = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < 0 ? `(${text})` : text;
};

function Row({ row }) {
  const [date, number, text, value, cleared] = row.c;
  const gap = row.gap ? 'pt-5' : '';
  if (row.head) {
    return <tr>{row.c.map((label, i) => <th key={i} className={`${rh} !border-t-0 !border-b ${i >= 3 ? 'text-right' : 'text-left'}`}>{label}</th>)}</tr>;
  }
  if (row.span) return <tr><td colSpan="5" className={`${rc} ${gap} font-bold text-stone-900`}>{date}</td></tr>;
  if (row.wide) {
    return (
      <tr className="font-bold">
        <td colSpan="3" className={`${rc} ${gap}`}>{date}</td>
        <td className={`${rn} ${gap}`}><span className={row.rule ? 'border-b-2 border-stone-900 pb-0.5' : ''}>{amount(value)}</span></td>
        <td className={gap} />
      </tr>
    );
  }
  return (
    <tr className="border-b border-stone-100">
      <td className={`${rc} whitespace-nowrap`}>{date}</td>
      <td className={`${rc} font-mono text-xs`}>{number}</td>
      <td className={`${rc} min-w-[12rem]`}>{text}</td>
      <td className={rn}>{amount(value)}</td>
      <td className={rn}>{cleared}</td>
    </tr>
  );
}

export default function ReconReport({ id, onClose }) {
  const q = useLoad(() => accounting.reconLayout(id), [id]);
  const d = q.data;
  const file = (download) => openReconReport(id, { download }).catch((e) => toast.error(errMsg(e, 'Could not open the report.')));

  return (
    <Modal title="Bank reconciliation report" onClose={onClose} extraWide>
      <div className="mb-3 flex gap-2">
        <Btn onClick={() => file(true)}>Download PDF</Btn>
        <Btn variant="ghost" onClick={() => file(false)}>Open PDF</Btn>
      </div>
      {q.loading && !d ? <Loading /> : !d ? <Empty>{q.error || 'Could not load.'}</Empty> : (
        <>
        {d.postedFigures ? <p className="mb-3 rounded-xl bg-amber-50 p-2.5 text-sm text-amber-900">The books changed after this was posted. This report shows them as they are now. G/L balance when posted: {amount(d.postedFigures.glBalance)}.</p> : null}
        <ReportSheet
          company={d.company}
          title="Bank Reconciliation Report"
          period={`As of ${fmtDate(d.closingDate)} · ${d.number}`}
          subtitle={`G/L account ${d.account} · ${d.accountName}${d.bankAccountNumber ? ` · A/c ${d.bankAccountNumber}` : ''} · ${d.status === 'posted' ? `Posted ${fmtDate(d.postedAt)}${d.postedByName ? ` by ${d.postedByName}` : ''}` : 'Draft, not posted'}`}
        >
          <table className="w-full">
            <tbody>{d.rows.map((row, i) => <Row key={i} row={row} />)}</tbody>
          </table>
        </ReportSheet>
        </>
      )}
    </Modal>
  );
}
