import { useEffect, useState } from 'react';
import { accounting, fetchLogoUrl } from '../../../services/admin/accountingApi.js';
import { Badge, Btn, Card, Field, Loading, Modal, TableWrap, fmtDate, inr, inputCls, td, th, today, useAction, useLoad } from '../../../components/finance/ui.jsx';

const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal'
];
const RATES = [0, 0.25, 3, 5, 12, 18, 28];

/** A licence's validity: green, amber when it ends within 60 days, red once it has ended. */
function Validity({ date }) {
  if (!date) return null;
  const days = Math.ceil((new Date(date).getTime() - new Date(today()).getTime()) / 86400000);
  if (days < 0) return <Badge tone="red">Expired {fmtDate(date)}</Badge>;
  if (days <= 60) return <Badge tone="amber">Expires in {days} day{days === 1 ? '' : 's'}</Badge>;
  return <Badge tone="green">Valid till {fmtDate(date)}</Badge>;
}

function Logo({ settings, reload }) {
  const [busy, act] = useAction();
  const [url, setUrl] = useState('');
  const has = Boolean(settings.logoDocId);
  useEffect(() => {
    let alive = true;
    let made = '';
    if (has) fetchLogoUrl().then((u) => { if (alive) { made = u; setUrl(u); } else if (u) URL.revokeObjectURL(u); });
    else setUrl('');
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [has, settings.logoDocId]);

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    const r = await act(() => accounting.uploadLogo(body), 'Logo saved — it now appears on invoices, reports and purchase documents.');
    if (r.ok) reload();
  }

  return (
    <div>
      <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-brand-300 bg-brand-50 text-center text-xs text-stone-500">
        {url ? <img src={url} alt="Company logo" className="max-h-full max-w-full object-contain" /> : 'No logo yet'}
      </div>
      <label className="mt-2 inline-block cursor-pointer rounded-xl border border-brand-200 bg-white px-3 py-1.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">
        {has ? 'Replace logo' : 'Upload logo'}
        <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={pick} disabled={busy} />
      </label>
      {has ? <button type="button" disabled={busy} onClick={async () => { const r = await act(() => accounting.removeLogo(), 'Logo removed.'); if (r.ok) reload(); }} className="ml-2 text-sm text-rose-700 underline">Remove</button> : null}
      <p className="mt-1 text-xs text-stone-500">PNG or JPG, under 1 MB.</p>
    </div>
  );
}

// ── Chart of accounts ────────────────────────────────────────────────────────
const GROUP_LABEL = { asset: 'Asset', liability: 'Liability', equity: 'Equity', income: 'Income', expense: 'Expense' };
const SIDE = { debit: 'Debit', credit: 'Credit' };
const REPORT = { balance_sheet: 'Balance sheet', income_statement: 'Income statement' };
const START = { asset: 1000, liability: 2000, equity: 3000, income: 4000, expense: 5000 };

/** The statement group that follows from the three choices (mirrors the server). */
function groupOf({ normalBalance, reportType, group }) {
  if (reportType === 'balance_sheet') return normalBalance === 'debit' ? 'asset' : group === 'equity' ? 'equity' : 'liability';
  return normalBalance === 'credit' ? 'income' : 'expense';
}
/** The next free code in the group's range (1xxx assets … 5xxx expenses), in steps of 10. */
function nextCode(accounts, type) {
  const base = START[type];
  const used = new Set(accounts.map((a) => Number(a.code)));
  let code = base + 10;
  while (used.has(code) && code < base + 990) code += 10;
  return String(code);
}

function AccountForm({ account, accounts, onClose, onSaved }) {
  const [busy, act] = useAction();
  const editing = Boolean(account);
  const locked = editing && (account.isSystem || account.used); // type can no longer change
  const [f, setF] = useState(
    account
      ? { code: account.code, name: account.name, normalBalance: account.normalBalance, reportType: account.reportType, group: account.type === 'equity' ? 'equity' : 'liability', description: account.description || '' }
      : { code: nextCode(accounts, 'expense'), name: '', normalBalance: 'debit', reportType: 'income_statement', group: 'liability', description: '' }
  );
  const type = groupOf(f);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  // Picking the nature suggests a fresh code in the right range, unless the person already typed their own.
  const change = (patch) =>
    setF((x) => {
      const next = { ...x, ...patch };
      return !editing && x.code === nextCode(accounts, groupOf(x)) ? { ...next, code: nextCode(accounts, groupOf(next)) } : next;
    });

  async function submit(e) {
    e.preventDefault();
    const body = { name: f.name, description: f.description };
    const r = await act(
      () => (editing ? accounting.updateAccount(account._id, locked ? body : { ...body, normalBalance: f.normalBalance, reportType: f.reportType, group: f.group }) : accounting.createAccount({ ...f })),
      editing ? 'Account updated.' : 'Account added.'
    );
    if (r.ok) onSaved();
  }

  return (
    <Modal title={editing ? `Edit account ${account.code}` : 'Add a general-ledger account'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
          <Field label="Code" hint="4–6 digits"><input required disabled={editing} inputMode="numeric" maxLength={6} className={inputCls} value={f.code} onChange={set('code')} /></Field>
          <Field label="Account name"><input required maxLength={80} className={inputCls} value={f.name} onChange={set('name')} placeholder="e.g. Staff Welfare, Loan from Bank" /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Normal balance" hint="The side this account grows on">
            <select disabled={locked} className={inputCls} value={f.normalBalance} onChange={(e) => change({ normalBalance: e.target.value })}>
              <option value="debit">Debit</option><option value="credit">Credit</option>
            </select>
          </Field>
          <Field label="Report" hint="Where it appears">
            <select disabled={locked} className={inputCls} value={f.reportType} onChange={(e) => change({ reportType: e.target.value })}>
              <option value="balance_sheet">Balance sheet</option><option value="income_statement">Income statement (profit &amp; loss)</option>
            </select>
          </Field>
        </div>
        {f.reportType === 'balance_sheet' && f.normalBalance === 'credit' ? (
          <Field label="Balance-sheet group">
            <select disabled={locked} className={inputCls} value={f.group} onChange={(e) => change({ group: e.target.value })}>
              <option value="liability">Liability (money you owe)</option><option value="equity">Equity (owner’s money in the business)</option>
            </select>
          </Field>
        ) : null}
        <Field label="Note (optional)"><input maxLength={200} className={inputCls} value={f.description} onChange={set('description')} /></Field>
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">
          This will be an <strong>{GROUP_LABEL[type].toLowerCase()}</strong> account: it grows with a {f.normalBalance}, and shows on the {REPORT[f.reportType].toLowerCase()}.
          {type === 'expense' ? ' You can pick it for running costs and vendor bills.' : ''}
        </p>
        {locked ? <p className="text-xs text-stone-500">{account.isSystem ? 'Built-in accounts keep their type.' : 'This account already has postings, so its type is fixed; you can still rename it.'}</p> : null}
        <div className="flex justify-end gap-2"><Btn variant="ghost" onClick={onClose}>Cancel</Btn><Btn type="submit" disabled={busy}>{editing ? 'Save' : 'Add account'}</Btn></div>
      </form>
    </Modal>
  );
}

function ChartOfAccounts() {
  const [busy, act] = useAction();
  const q = useLoad(() => accounting.accounts());
  const [form, setForm] = useState(null); // {} = new, account = edit
  const accounts = q.data || [];
  const order = ['asset', 'liability', 'equity', 'income', 'expense'];
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-brand-900">Chart of accounts</h2>
          <p className="text-xs text-stone-500">The general-ledger accounts every entry is posted to. Add your own — say a bank loan or staff welfare — choosing its normal balance (debit or credit) and the report it belongs on.</p>
        </div>
        <Btn onClick={() => setForm({})}>+ Add account</Btn>
      </div>
      {q.loading && !accounts.length ? <Loading /> : (
        <TableWrap>
          <table className="min-w-full">
            <thead className="bg-brand-50/70"><tr><th className={th}>Code</th><th className={th}>Account</th><th className={th}>Normal balance</th><th className={th}>Report</th><th className={th}>Group</th><th className={`${th} text-right`}>Balance</th><th className={th}></th></tr></thead>
            <tbody>
              {[...accounts].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || a.code.localeCompare(b.code)).map((a) => (
                <tr key={a.code} className="border-t border-brand-100">
                  <td className={`${td} font-mono`}>{a.code}</td>
                  <td className={td}>{a.name}{a.isSystem ? <span className="ml-1.5"><Badge>Built-in</Badge></span> : null}{a.isActive === false ? <span className="ml-1.5"><Badge tone="red">Off</Badge></span> : null}{a.description ? <span className="block text-xs text-stone-500">{a.description}</span> : null}</td>
                  <td className={td}>{SIDE[a.normalBalance]}</td>
                  <td className={td}>{REPORT[a.reportType]}</td>
                  <td className={td}>{GROUP_LABEL[a.type]}</td>
                  <td className={`${td} text-right`}>{inr(a.balance)}</td>
                  <td className={td}>
                    <div className="flex gap-1.5">
                      <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" onClick={() => setForm(a)}>Edit</Btn>
                      {!a.isSystem ? <Btn variant="ghost" className="!h-8 !px-2.5 text-xs" disabled={busy} onClick={async () => { const r = await act(() => accounting.updateAccount(a._id, { isActive: a.isActive === false }), a.isActive === false ? 'Account switched on.' : 'Account switched off.'); if (r.ok) q.reload(); }}>{a.isActive === false ? 'Switch on' : 'Switch off'}</Btn> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <p className="mt-2 text-xs text-stone-500">An account that has postings keeps its type, so past reports never change; you can still rename it or switch it off. Balances are shown on each account’s normal side.</p>
      {form ? <AccountForm account={form._id ? form : null} accounts={accounts} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} /> : null}
    </Card>
  );
}

export default function SettingsPage() {
  const [busy, act] = useAction();
  const q = useLoad(() => accounting.settings());
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (q.data && !form) setForm({ ...q.data });
  }, [q.data, form]);

  if (!form) return <Loading />;
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setLicence = (i, patch) => setForm((f) => ({ ...f, licences: f.licences.map((l, n) => (n === i ? { ...l, ...patch } : l)) }));
  const registered = Boolean(form.gstin?.trim());

  async function save(e) {
    e.preventDefault();
    const r = await act(() => accounting.saveSettings({ ...form, defaultGstRate: Number(form.defaultGstRate) }), 'Business settings saved.');
    if (r.ok) {
      setForm({ ...r.result });
      q.reload();
    }
  }

  return (
    <div className="space-y-4">
    <form onSubmit={save} className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-brand-900">Business settings</h1>
        <p className="text-sm text-stone-600">Your registration numbers, licences and tax rates. They print on every customer invoice, purchase order and report. Only people with this permission can see or change them.</p>
      </div>

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-brand-900">Company</h2>
        <div className="grid gap-4 md:grid-cols-[10rem_1fr]">
          <Logo settings={q.data || form} reload={q.reload} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Trading name"><input className={inputCls} maxLength={80} value={form.companyName} onChange={set('companyName')} /></Field>
            <Field label="Legal name" hint="As registered, if different"><input className={inputCls} maxLength={120} value={form.legalName} onChange={set('legalName')} /></Field>
            <div className="sm:col-span-2"><Field label="Registered address"><input className={inputCls} maxLength={200} value={form.address} onChange={set('address')} /></Field></div>
            <Field label="State" hint="Decides CGST + SGST (same state) or IGST (another state)">
              <select className={inputCls} value={form.state} onChange={set('state')}>
                <option value="">Choose…</option>
                {STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
            <Field label="Phone"><input className={inputCls} maxLength={30} value={form.phone} onChange={set('phone')} /></Field>
            <Field label="Email"><input type="email" className={inputCls} maxLength={80} value={form.email} onChange={set('email')} /></Field>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold text-brand-900">Tax registration</h2>
        <p className="mb-3 text-xs text-stone-500">{registered ? 'GST-registered: invoices are issued as Tax Invoices with GST shown.' : 'No GSTIN entered: invoices are issued without GST, because only a registered business may charge it.'}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="GSTIN" hint="15 characters, e.g. 33AAAAA0000A1Z5"><input className={`${inputCls} uppercase`} maxLength={15} value={form.gstin} onChange={set('gstin')} /></Field>
          <Field label="PAN" hint="10 characters"><input className={`${inputCls} uppercase`} maxLength={10} value={form.pan} onChange={set('pan')} /></Field>
          <Field label="Default GST rate" hint="Used for any product without its own rate. Prices you show customers are treated as GST-inclusive.">
            <select className={inputCls} value={form.defaultGstRate} onChange={set('defaultGstRate')}>
              {RATES.map((r) => <option key={r} value={r}>{r}%</option>)}
            </select>
          </Field>
        </div>
        <p className="mt-2 text-xs text-stone-500">A product's own GST rate and HSN code are set on the product itself (Products → edit).</p>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-brand-900">Licences</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <Field label="FSSAI licence number" hint="14 digits — printed on invoices"><input className={inputCls} inputMode="numeric" maxLength={14} value={form.fssaiNumber} onChange={set('fssaiNumber')} /></Field>
          <Field label="FSSAI valid till"><input type="date" className={inputCls} value={form.fssaiExpiry} onChange={set('fssaiExpiry')} /></Field>
          <div className="pb-2"><Validity date={form.fssaiExpiry} /></div>
        </div>
        <div className="mt-4 space-y-2">
          <p className="text-sm font-semibold text-stone-700">Other licences and registrations</p>
          {form.licences.length === 0 ? <p className="text-sm text-stone-500">None added. Add things like a shop licence, IEC code or trade licence.</p> : null}
          {form.licences.map((l, i) => (
            <div key={i} className="grid gap-2 rounded-xl border border-brand-100 p-2 sm:grid-cols-[1fr_1fr_10rem_auto_auto] sm:items-center sm:border-0 sm:p-0">
              <input aria-label="Licence name" placeholder="Name (e.g. Shop & Establishment)" className={inputCls} value={l.name} onChange={(e) => setLicence(i, { name: e.target.value })} />
              <input aria-label="Licence number" placeholder="Number" className={inputCls} value={l.number} onChange={(e) => setLicence(i, { number: e.target.value })} />
              <input aria-label="Valid till" type="date" className={inputCls} value={l.validTill} onChange={(e) => setLicence(i, { validTill: e.target.value })} />
              <Validity date={l.validTill} />
              <button type="button" aria-label={`Remove licence ${i + 1}`} onClick={() => setForm((f) => ({ ...f, licences: f.licences.filter((_, n) => n !== i) }))} className="text-stone-400 hover:text-rose-600">✕</button>
            </div>
          ))}
          {form.licences.length < 12 ? <button type="button" onClick={() => setForm((f) => ({ ...f, licences: [...f.licences, { name: '', number: '', validTill: '' }] }))} className="text-sm font-semibold text-brand-700 underline">+ Add a licence</button> : null}
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-brand-900">Customer invoices</h2>
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Field label="Number prefix" hint={`Looks like ${(form.invoicePrefix || 'NG').toUpperCase()}/2026-27/00001`}><input className={`${inputCls} uppercase`} maxLength={6} value={form.invoicePrefix} onChange={set('invoicePrefix')} /></Field>
          <Field label="Terms printed at the bottom" hint="Return policy, jurisdiction, anything legal you want on the invoice"><textarea rows="3" maxLength={600} className="w-full rounded-xl border border-brand-200 px-3 py-2 text-sm outline-none focus:border-brand-500" value={form.invoiceTerms} onChange={set('invoiceTerms')} /></Field>
        </div>
        <p className="mt-2 text-xs text-stone-500">Invoice numbers run 1, 2, 3… with no gaps within each financial year (April–March). An issued invoice never changes, even if you edit these details later.</p>
      </Card>

      <div className="sticky bottom-3 flex justify-end"><Btn type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save business settings'}</Btn></div>
    </form>
    <ChartOfAccounts />
    </div>
  );
}
