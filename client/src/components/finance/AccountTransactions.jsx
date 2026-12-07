import { accounting } from '../../services/admin/accountingApi.js';
import { fig } from './ReportSheet.jsx';
import { Empty, Loading, Modal, TableWrap, fmtDate, td, th, useLoad } from './ui.jsx';

export const TYPE = {
  sale: 'Customer invoice', refund: 'Refund', bill: 'Vendor bill (payable)', bill_payment: 'Bill payment',
  manual: 'Journal entry', opening: 'Opening entry', reversal: 'Reversal', payroll: 'Payroll',
  salary_payment: 'Salary payment', statutory_payment: 'Statutory payment', bank_recon: 'Bank adjustment', gateway_transfer: 'Online payment to bank'
};

/** Pop-up general ledger for one account over the report's period. */
export default function AccountTransactions({ code, name, from, to, basis, onClose }) {
  const q = useLoad(() => accounting.ledger(code, { from, to, basis }), [code, from, to, basis]);
  const d = q.data;
  // Same sign as the trial balance: debit positive, credit in brackets.
  const sign = d && ['asset', 'expense'].includes(d.account.type) ? 1 : -1;

  return (
    <Modal title={`${code} · ${name}`} onClose={onClose} extraWide>
      <p className="mb-3 text-sm text-stone-600">
        {fmtDate(from)} – {fmtDate(to)} · {basis === 'cash' ? 'Cash' : 'Accrual'} book. Amounts in ₹. Debit balances are positive; credit balances are in brackets.
      </p>
      {q.loading && !d ? <Loading /> : !d ? <Empty>{q.error || 'Could not load.'}</Empty> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70">
              <tr>
                <th className={th}>Date</th><th className={th}>Entry</th><th className={th}>Type</th><th className={th}>Reference</th><th className={th}>Description</th>
                <th className={`${th} text-right`}>Debit</th><th className={`${th} text-right`}>Credit</th><th className={`${th} text-right`}>Balance</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-brand-100 bg-stone-50">
                <td className={`${td} font-semibold`} colSpan="7">Beginning balance</td>
                <td className={`${td} whitespace-nowrap text-right font-semibold`}>{fig(sign * d.opening)}</td>
              </tr>
              {d.rows.length === 0 ? <tr><td colSpan="8" className="px-3 py-6 text-center text-sm text-stone-500">No transactions in this period.</td></tr> : null}
              {d.rows.map((r, i) => (
                <tr key={`${r.entryId}-${i}`} className="border-t border-brand-100">
                  <td className={`${td} whitespace-nowrap`}>{fmtDate(r.date)}</td>
                  <td className={`${td} font-mono`}>#{r.entryNo}</td>
                  <td className={`${td} whitespace-nowrap`}>{TYPE[r.sourceType] || r.sourceType}</td>
                  <td className={`${td} whitespace-nowrap font-mono text-xs`}>{r.reference || '—'}</td>
                  <td className={`${td} min-w-[12rem]`}>{r.memo}{r.note ? <span className="block text-xs text-stone-500">{r.note}</span> : null}</td>
                  <td className={`${td} text-right`}>{r.debit ? fig(r.debit) : ''}</td>
                  <td className={`${td} text-right`}>{r.credit ? fig(r.credit) : ''}</td>
                  <td className={`${td} whitespace-nowrap text-right`}>{fig(sign * r.balance)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold">
                <td className={td} colSpan="5">Total</td>
                <td className={`${td} text-right`}>{fig(d.totalDebit)}</td>
                <td className={`${td} text-right`}>{fig(d.totalCredit)}</td>
                <td className={td}></td>
              </tr>
              <tr className="border-t border-brand-200 bg-brand-100/60 font-semibold">
                <td className={td} colSpan="7">Ending balance</td>
                <td className={`${td} whitespace-nowrap text-right`}>{fig(sign * d.closing)}</td>
              </tr>
            </tbody>
          </table>
        </TableWrap>
      )}
    </Modal>
  );
}
