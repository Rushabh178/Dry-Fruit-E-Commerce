import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../components/live/Live.jsx';
import usePermissions from '../hooks/usePermissions.js';
import { serviceAreaAdmin } from '../services/serviceArea/serviceAreaApi.js';

const msg = (error, fallback) => error?.response?.data?.message || error?.message || fallback;
const inputCls = 'w-full rounded-2xl border border-brand-200 bg-white px-3 py-2 text-sm text-brand-900 outline-none focus:border-brand-500';

// Starting points only: the owner confirms them against the real delivery map.
const PRESETS = [
  { name: 'Pune', state: 'Maharashtra', pincodes: '411001-411062' },
  { name: 'Chhatrapati Sambhajinagar (Aurangabad)', state: 'Maharashtra', pincodes: '431001-431010' }
];

/** How many PIN codes the text holds (the server does the strict check when saving). */
function countPins(text) {
  const set = new Set();
  for (const token of String(text || '').replace(/\s*[-–—]\s*/g, '-').split(/[\s,;]+/).filter(Boolean)) {
    const range = /^(\d{6})-(\d{6})$/.exec(token);
    if (range && Number(range[2]) >= Number(range[1]) && Number(range[2]) - Number(range[1]) < 2000) {
      for (let p = Number(range[1]); p <= Number(range[2]); p += 1) set.add(p);
    } else if (/^[1-9]\d{5}$/.test(token)) set.add(Number(token));
  }
  return set.size;
}

function Toggle({ checked, onToggle, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${checked ? 'bg-brand-700' : 'bg-stone-300'}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

function AreaForm({ initial, onCancel, onSaved }) {
  const [form, setForm] = useState({ name: initial?.name || '', state: initial?.state || 'Maharashtra', pincodes: initial?.pincodes?.join(', ') || '' });
  const [saving, setSaving] = useState(false);
  const count = useMemo(() => countPins(form.pincodes), [form.pincodes]);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await serviceAreaAdmin.saveArea(initial?._id || null, { ...form, isActive: initial ? initial.isActive : true });
      toast.success('Delivery area saved.');
      onSaved();
    } catch (error) {
      toast.error(msg(error, 'Could not save the area.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-3xl border border-brand-200 bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold text-brand-900">{initial ? `Edit ${initial.name}` : 'Add a delivery area'}</h2>
      {!initial ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
          <span>Start from:</span>
          {PRESETS.map((p) => (
            <button key={p.name} type="button" onClick={() => setForm(p)} className="rounded-full border border-brand-200 px-3 py-1 font-semibold text-brand-700 hover:bg-brand-50">{p.name}</button>
          ))}
          <span className="text-stone-500">(edit the PIN codes to match the areas you really serve)</span>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium text-stone-700"><span>Area name</span><input required maxLength={80} className={inputCls} value={form.name} onChange={set('name')} placeholder="e.g. Pune" /></label>
        <label className="space-y-1 text-sm font-medium text-stone-700"><span>State</span><input maxLength={60} className={inputCls} value={form.state} onChange={set('state')} /></label>
      </div>
      <label className="block space-y-1 text-sm font-medium text-stone-700">
        <span>PIN codes</span>
        <textarea required rows={5} className={`${inputCls} font-mono`} value={form.pincodes} onChange={set('pincodes')} placeholder={'411001, 411002, 411014\n411001-411062 (a range)\nPaste a list from a spreadsheet too.'} />
        <span className="block text-xs font-normal text-stone-500">Separate with commas, spaces or new lines. Use a dash for a range, for example 411001-411062. {count} PIN code{count === 1 ? '' : 's'} so far.</span>
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-full border border-brand-200 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50">Cancel</button>
        <button type="submit" disabled={saving || !count} className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save area'}</button>
      </div>
    </form>
  );
}

function AdminDeliveryAreasPage() {
  const { can } = usePermissions();
  const canEdit = can('areas.edit');
  const live = useLiveVersion();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | 'new' | area
  const [openId, setOpenId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const next = await serviceAreaAdmin.overview();
      setData(next);
      setMessage(next.message || '');
    } catch (error) {
      toast.error(msg(error, 'Could not load delivery areas.'));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [live]);

  async function run(fn, ok) {
    setBusy(true);
    try {
      const result = await fn();
      if (ok) toast.success(ok);
      return result;
    } catch (error) {
      toast.error(msg(error, 'Something went wrong.'));
      return null;
    } finally {
      setBusy(false);
    }
  }

  const toggleRestriction = async () => {
    const next = await run(() => serviceAreaAdmin.saveSettings({ enabled: !data.enabled }), data.enabled ? 'Delivery is open to every PIN code again.' : 'Delivery is now limited to the areas below.');
    if (next) setData(next);
  };
  const saveMessage = async () => {
    const next = await run(() => serviceAreaAdmin.saveSettings({ message }), 'Message saved.');
    if (next) setData(next);
  };
  const toggleArea = async (area) => {
    await run(() => serviceAreaAdmin.saveArea(area._id, { name: area.name, state: area.state, pincodes: area.pincodes, isActive: !area.isActive }));
    load();
  };
  const remove = async (area) => {
    if (!window.confirm(`Remove ${area.name}? Customers with these PIN codes will no longer be able to order${data.enabled ? '' : ' once the restriction is on'}.`)) return;
    await run(() => serviceAreaAdmin.deleteArea(area._id), 'Area removed.');
    load();
  };

  if (loading) return <p className="py-10 text-center text-sm text-stone-500">Loading…</p>;
  if (!data) return <p className="py-10 text-center text-sm text-stone-500">Could not load delivery areas.</p>;
  const activeAreas = data.areas.filter((a) => a.isActive);
  const totalPins = activeAreas.reduce((s, a) => s + a.count, 0);

  return (
    <section className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-brand-900">Delivery areas</h1>
        <p className="text-sm text-stone-600">Choose where you deliver. When the limit is on, customers can only check out with a PIN code from an active area below.</p>
      </div>

      <div className="rounded-3xl border border-brand-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold text-brand-900">Only deliver to the areas below</p>
            <p className="text-sm text-stone-600">
              {data.enabled ? `On: ${totalPins} PIN code${totalPins === 1 ? '' : 's'} in ${activeAreas.length} area${activeAreas.length === 1 ? '' : 's'}. Everyone else sees a message at checkout.` : 'Off: customers can order to any PIN code.'}
            </p>
          </div>
          <Toggle checked={data.enabled} onToggle={toggleRestriction} disabled={!canEdit || busy} label="Only deliver to listed areas" />
        </div>
        <label className="mt-3 block space-y-1 text-sm font-medium text-stone-700">
          <span>Message for customers outside the area (optional)</span>
          <div className="flex flex-wrap gap-2">
            <input maxLength={240} disabled={!canEdit} className={`${inputCls} min-w-[16rem] flex-1`} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Leave empty to use: “Sorry, we do not deliver to this PIN code yet. We currently deliver in Pune, …”" />
            {canEdit ? <button type="button" disabled={busy || message === (data.message || '')} onClick={saveMessage} className="rounded-full border border-brand-200 px-4 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-50 disabled:opacity-50">Save message</button> : null}
          </div>
        </label>
      </div>

      {canEdit && !editing ? <button type="button" onClick={() => setEditing('new')} className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700">+ Add delivery area</button> : null}
      {editing ? <AreaForm initial={editing === 'new' ? null : editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} /> : null}

      {data.areas.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-brand-200 p-8 text-center text-sm text-stone-600">No delivery areas yet. Add Pune, Chhatrapati Sambhajinagar (Aurangabad) or any other area with its PIN codes.</p>
      ) : (
        <div className="grid gap-3">
          {data.areas.map((area) => (
            <article key={area._id} className="rounded-3xl border border-brand-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-brand-900">{area.name} <span className="text-sm font-normal text-stone-500">· {area.state}</span></h3>
                  <p className="text-sm text-stone-600">{area.count} PIN code{area.count === 1 ? '' : 's'} · {area.isActive ? <span className="font-semibold text-emerald-700">Delivering</span> : <span className="font-semibold text-stone-500">Switched off</span>}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setOpenId(openId === area._id ? '' : area._id)} className="text-sm font-semibold text-brand-700 underline">{openId === area._id ? 'Hide PIN codes' : 'Show PIN codes'}</button>
                  {canEdit ? (
                    <>
                      <Toggle checked={area.isActive} onToggle={() => toggleArea(area)} disabled={busy} label={`Deliver to ${area.name}`} />
                      <button type="button" onClick={() => { setEditing(area); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="rounded-full border border-brand-200 px-3 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50">Edit</button>
                      <button type="button" disabled={busy} onClick={() => remove(area)} className="rounded-full border border-rose-200 px-3 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-50">Remove</button>
                    </>
                  ) : null}
                </div>
              </div>
              {openId === area._id ? <p className="mt-3 break-words rounded-2xl bg-stone-50 p-3 font-mono text-xs leading-6 text-stone-700">{area.pincodes.join('  ')}</p> : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminDeliveryAreasPage;
