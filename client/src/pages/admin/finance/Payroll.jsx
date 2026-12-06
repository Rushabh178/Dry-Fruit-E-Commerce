import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { accounting, errMsg, openPayslip } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Card, Empty, Field, Loading, Modal, Stat, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const STATUS = { unpaid: ['To pay', 'amber'], paid: ['Paid', 'green'], void: ['Cancelled', 'red'] };
const monthNow = () => today().slice(0, 7);
const monthText = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const blank = { name: '', designation: '', phone: '', email: '', joinedOn: '', monthlySalary: '', monthlyDeduction: '', payNote: '' };

function EmployeeForm({ employee, onClose, onSaved }) {
  const [busy, act] = useAction();
  const [f, setF] = useState(employee ? { ...blank, ...employee, joinedOn: employee.joinedOn ? String(employee.joinedOn).slice(0, 10) : '' } : blank);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    const r = await act(() => accounting.saveEmployee(employee?._id, { ...f, monthlySalary: Number(f.monthlySalary), monthlyDeduction: Number(f.monthlyDeduction || 0) }), 'Employee saved.');
    if (r.ok) onSaved();
  }
  return (
    <Modal title={employee ? 'Edit employee' : 'Add employee'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="Name"><input required className={inputCls} maxLength={80} value={f.name} onChange={set('name')} /></Field></div>
        <Field label="Role"><input className={inputCls} maxLength={60} placeholder="Packer, driver, accountant…" value={f.designation} onChange={set('designation')} /></Field>
        <Field label="Joined on"><input type="date" className={inputCls} value={f.joinedOn} onChange={set('joinedOn')} /></Field>
        <Field label="Monthly salary (₹)" hint="Gross, before deductions"><input required type="number" min="1" step="0.01" className={inputCls} value={f.monthlySalary} onChange={set('monthlySalary')} /></Field>
        <Field label="Monthly deductions (₹)" hint="PF, ESI, TDS etc. held back"><input type="number" min="0" step="0.01" className={inputCls} value={f.monthlyDeduction} onChange={set('monthlyDeduction')} /></Field>
        <Field label="Phone"><input className={inputCls} maxLength={30} value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input type="email" className={inputCls} maxLength={80} value={f.email} onChange={set('email')} /></Field>
        <div className="sm:col-span-2"><Field label="How they are paid" hint="A note like “HDFC salary account” or “UPI”. Do not enter full account numbers."><input className={inputCls} maxLength={120} value={f.payNote} onChange={set('payNote')} /></Field></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>Save</Btn></div>
      </form>
    </Modal>
  );
}

function RunPayroll({ month, staff, existing, onClose, onDone }) {
  const [busy, act] = useAction();
  const done = new Set(existing.map((p) => String(p.employeeId)));
  const [rows, setRows] = useState(() => staff.filter((e) => e.isActive && !done.has(String(e._id))).map((e) => ({ employeeId: e._id, name: e.name, gross: e.monthlySalary, deductions: e.monthlyDeduction || 0, note: '' })));
  const set = (i, p) => setRows((xs) => xs.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const net = rows.reduce((s, r) => s + Math.max(0, Number(r.gross || 0) - Number(r.deductions || 0)), 0);
  async function submit() {
    const r = await act(() => accounting.runPayroll({ month, items: rows.map((x) => ({ employeeId: x.employeeId, gross: Number(x.gross), deductions: Number(x.deductions || 0), note: x.note })) }));
    if (!r.ok) return;
    const { created, failed } = r.result;
    if (created.length) toast.success(`${created.length} payslip${created.length > 1 ? 's' : ''} created.`);
    failed.forEach((f) => toast.error(`${f.name}: ${f.error}`));
    onDone();
  }
  return (
    <Modal title={`Run payroll — ${monthText(month)}`} onClose={onClose} wide>
      {rows.length === 0 ? <Empty>Every active employee already has a payslip for this month.</Empty> : (
        <div className="space-y-3">
          <p className="text-sm text-stone-600">Check each amount. This books the salary cost now; you pay each person afterwards. Change a figure for this month only (a bonus, an absence) — their standard pay stays as it is.</p>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={r.employeeId} className="grid gap-2 rounded-xl border border-brand-100 p-2 sm:grid-cols-[1fr_7rem_7rem_1fr] sm:items-center">
                <span className="text-sm font-medium text-brand-900">{r.name}</span>
                <input aria-label={`${r.name} gross`} type="number" min="0" step="0.01" className={inputCls} value={r.gross} onChange={(e) => set(i, { gross: e.target.value })} />
                <input aria-label={`${r.name} deductions`} type="number" min="0" step="0.01" className={inputCls} value={r.deductions} onChange={(e) => set(i, { deductions: e.target.value })} />
                <input aria-label={`${r.name} note`} placeholder="Note (optional)" maxLength={200} className={inputCls} value={r.note} onChange={(e) => set(i, { note: e.target.value })} />
              </div>
            ))}
            <p className="hidden text-xs text-stone-500 sm:block">Columns: employee · gross · deductions · note</p>
          </div>
          <p className="text-sm font-semibold">Net pay to staff: {inr(net)}</p>
          <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={busy} onClick={submit}>Create {rows.length} payslip{rows.length > 1 ? 's' : ''}</Btn></div>
        </div>
      )}
    </Modal>
  );
}

function PayForm({ title, amount, fixed, onSubmit, onClose }) {
  const [busy, act] = useAction();
  const [value, setValue] = useState(amount);
  const [method, setMethod] = useState('bank');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  async function submit(e) {
    e.preventDefault();
    const r = await act(() => onSubmit({ amount: Number(value), method, date, reference }), 'Recorded.');
    if (r.ok) onClose(true);
  }
  return (
    <Modal title={title} onClose={() => onClose(false)}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Amount (₹)"><input required type="number" min="0.01" step="0.01" disabled={fixed} className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paid from"><select className={inputCls} value={method} onChange={(e) => setMethod(e.target.value)}><option value="bank">Bank</option><option value="cash">Cash in hand</option></select></Field>
          <Field label="Date"><input type="date" required className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        <Field label="Reference" hint="Transaction or challan number"><input className={inputCls} maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={() => onClose(false)}>Cancel</Btn><Btn type="submit" disabled={busy}>Record payment</Btn></div>
      </form>
    </Modal>
  );
}

export default function PayrollPage() {
  const [month, setMonth] = useState(monthNow());
  const [busy, act] = useAction();
  const summaryQ = useLoad(() => accounting.payrollSummary());
  const staffQ = useLoad(() => accounting.employees());
  const slipsQ = useLoad(() => accounting.payslips({ month }), [month]);
  const [editing, setEditing] = useState(null); // employee object, or {} for new
  const [running, setRunning] = useState(false);
  const [paying, setPaying] = useState(null); // payslip
  const [remitting, setRemitting] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const s = summaryQ.data;
  const staff = staffQ.data || [];
  const slips = slipsQ.data;
  const visibleStaff = useMemo(() => staff.filter((e) => showInactive || e.isActive), [staff, showInactive]);
  const refresh = () => {
    summaryQ.reload();
    staffQ.reload();
    slipsQ.reload();
  };
  const open = (p, download) => openPayslip(p._id, { download }).catch((e) => toast.error(errMsg(e, 'Could not open the salary slip.')));
  const cancel = async (p) => {
    if (!window.confirm(`Cancel ${p.employeeName}'s payslip for ${monthText(p.month)}? The cost is reversed and you can run the month again.`)) return;
    const r = await act(() => accounting.voidPayslip(p._id), 'Payslip cancelled.');
    if (r.ok) refresh();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Payroll</h1>
          <p className="text-sm text-stone-600">Staff salaries, monthly payslips and the deductions you owe. Everything posts to the ledger by itself. Only people with payroll access can see this page.</p>
        </div>
        <Btn onClick={() => setEditing({})}>+ Add employee</Btn>
      </div>

      {s ? (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <Stat label="Active staff" value={s.activeEmployees} />
          <Stat label="Monthly gross" value={inr(s.monthlyGross)} hint="Standard pay" />
          <Stat label="Monthly net" value={inr(s.monthlyNet)} hint="After deductions" />
          <Stat label="Salaries to pay" value={inr(s.salariesOwed)} tone={s.salariesOwed > 0 ? 'text-amber-700' : undefined} hint="Payslips not yet paid" />
          <Stat label="Deductions held" value={inr(s.deductionsHeld)} tone={s.deductionsHeld > 0 ? 'text-amber-700' : undefined} hint="PF / ESI / TDS to pay over" />
        </div>
      ) : null}

      <Card>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-brand-900">Payslips · {monthText(month)}</h2>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Month"><input type="month" className={inputCls} value={month} max={monthNow()} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Field>
            <Btn disabled={busy || !staff.some((e) => e.isActive)} onClick={() => setRunning(true)}>Run payroll</Btn>
            {s?.deductionsHeld > 0 ? <Btn variant="ghost" onClick={() => setRemitting(true)}>Pay deductions over</Btn> : null}
          </div>
        </div>
        {slipsQ.loading && !slips ? <Loading /> : !slips?.rows.length ? <Empty>No payslips for this month yet. Add your staff, then choose “Run payroll”.</Empty> : (
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Employee</th><th className={`${th} text-right`}>Gross</th><th className={`${th} text-right`}>Deductions</th><th className={`${th} text-right`}>Net pay</th><th className={th}>Status</th><th className={th}></th></tr></thead>
              <tbody>
                {slips.rows.map((p) => (
                  <tr key={p._id} className="border-t border-brand-100">
                    <td className={td}>{p.employeeName}{p.designation ? <span className="block text-xs text-stone-500">{p.designation}</span> : null}{p.note ? <span className="block text-xs text-stone-500">{p.note}</span> : null}</td>
                    <td className={`${td} text-right`}>{inr(p.gross)}</td>
                    <td className={`${td} text-right`}>{p.deductions ? inr(p.deductions) : ''}</td>
                    <td className={`${td} text-right font-medium`}>{inr(p.net)}</td>
                    <td className={td}><Badge tone={STATUS[p.status][1]}>{STATUS[p.status][0]}</Badge>{p.status === 'paid' ? <span className="block text-xs text-stone-500">{fmtDate(p.paidAt)} · {p.payMethod}</span> : null}</td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-1.5">
                        {p.status === 'unpaid' ? <Btn className="!h-8 !px-2.5 text-xs" onClick={() => setPaying(p)}>Pay</Btn> : null}
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => open(p, false)}>Slip</Btn>
                        {p.status === 'unpaid' ? <Btn variant="danger" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={() => cancel(p)}>Cancel</Btn> : null}
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="border-t-2 border-brand-200 bg-brand-50/60 font-semibold">
                  <td className={td}>Total</td><td className={`${td} text-right`}>{inr(slips.totals.gross)}</td><td className={`${td} text-right`}>{inr(slips.totals.deductions)}</td><td className={`${td} text-right`}>{inr(slips.totals.net)}</td>
                  <td className={td} colSpan="2">Paid {inr(slips.totals.paid)} · To pay {inr(slips.totals.unpaid)}</td>
                </tr>
              </tbody>
            </table>
          </TableWrap>
        )}
        <p className="mt-2 text-xs text-stone-500">Salary cost is booked when you run payroll (accrual book) and counted when you pay it (cash book). Each salary appears in the journal with its amount, so anyone who can open the journal can see it.</p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-brand-900">Staff</h2>
          <label className="flex items-center gap-2 text-sm text-stone-600"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show former staff</label>
        </div>
        {staffQ.loading && !staff.length ? <Loading /> : !visibleStaff.length ? <Empty>No employees yet.</Empty> : (
          <TableWrap>
            <table className="min-w-full">
              <thead className="bg-brand-50/70"><tr><th className={th}>Name</th><th className={th}>Role</th><th className={`${th} text-right`}>Salary</th><th className={`${th} text-right`}>Deductions</th><th className={th}>Paid via</th><th className={th}></th></tr></thead>
              <tbody>
                {visibleStaff.map((e) => (
                  <tr key={e._id} className="border-t border-brand-100">
                    <td className={td}>{e.name}{!e.isActive ? <span className="ml-1.5"><Badge>Left</Badge></span> : null}<span className="block text-xs text-stone-500">{e.phone}</span></td>
                    <td className={td}>{e.designation || '—'}</td>
                    <td className={`${td} text-right`}>{inr(e.monthlySalary)}</td>
                    <td className={`${td} text-right`}>{e.monthlyDeduction ? inr(e.monthlyDeduction) : ''}</td>
                    <td className={td}>{e.payNote || '—'}</td>
                    <td className={td}>
                      <div className="flex gap-1.5">
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setEditing(e)}>Edit</Btn>
                        <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={async () => { const r = await act(() => accounting.saveEmployee(e._id, { ...e, joinedOn: e.joinedOn, isActive: !e.isActive }), e.isActive ? 'Marked as left.' : 'Back on the payroll.'); if (r.ok) refresh(); }}>{e.isActive ? 'Mark left' : 'Re-activate'}</Btn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {editing ? <EmployeeForm employee={editing._id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} /> : null}
      {running ? <RunPayroll month={month} staff={staff} existing={(slips?.rows || []).filter((p) => p.status !== 'void')} onClose={() => setRunning(false)} onDone={() => { setRunning(false); refresh(); }} /> : null}
      {paying ? <PayForm title={`Pay ${paying.employeeName} — ${monthText(paying.month)}`} amount={paying.net} fixed onSubmit={(b) => accounting.payPayslip(paying._id, b)} onClose={(ok) => { setPaying(null); if (ok) refresh(); }} /> : null}
      {remitting ? <PayForm title="Pay deductions over (PF / ESI / TDS)" amount={s?.deductionsHeld || ''} onSubmit={(b) => accounting.remitDeductions(b)} onClose={(ok) => { setRemitting(false); if (ok) refresh(); }} /> : null}
    </section>
  );
}
