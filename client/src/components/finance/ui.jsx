import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../live/Live.jsx';
import { errMsg } from '../../services/admin/accountingApi.js';

export const inr = (value) =>
  `${Number(value) < 0 ? '−' : ''}₹${Math.abs(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
/** Report style: negative amounts in brackets. */
export const acct = (value) => (Number(value) < 0 ? `(${inr(-Number(value))})` : inr(Number(value) || 0));
export const fmtDate = (value) => (value ? new Date(value).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const today = () => new Date().toISOString().slice(0, 10);

export const inputCls = 'h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-500';

export function Card({ children, className = '' }) {
  return <div className={`rounded-2xl border border-brand-100 bg-white p-4 shadow-sm ${className}`}>{children}</div>;
}

export function Stat({ label, value, hint, tone = 'text-brand-900' }) {
  return (
    <Card>
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-stone-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold sm:text-2xl ${tone}`}>{value}</p>
      {hint ? <p className="text-xs text-stone-500">{hint}</p> : null}
    </Card>
  );
}

const BTN = {
  primary: 'bg-brand-800 text-white hover:bg-brand-700',
  ghost: 'border border-brand-200 bg-white text-brand-800 hover:bg-brand-50',
  danger: 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50'
};
export function Btn({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${BTN[variant]} ${className}`}
    />
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1 text-sm font-medium text-stone-700">
      <span>{label}</span>
      {children}
      {hint ? <span className="block text-xs font-normal text-stone-500">{hint}</span> : null}
    </label>
  );
}

export function Badge({ tone = 'stone', children }) {
  const tones = {
    stone: 'bg-stone-100 text-stone-700',
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    red: 'bg-rose-100 text-rose-800',
    blue: 'bg-sky-100 text-sky-800'
  };
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** Full-screen sheet on phones, centred dialog on larger screens. Esc and the backdrop close it. */
export function Modal({ title, onClose, children, wide = false, extraWide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input,select,textarea,button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-premium sm:rounded-3xl ${extraWide ? 'sm:max-w-5xl' : wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-brand-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Loads data now and again whenever anything in the finance topics changes (live updates). */
export function useLoad(loader, deps = []) {
  const live = useLiveVersion();
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [tick, setTick] = useState(0);
  const run = useRef(loader);
  run.current = loader;
  useEffect(() => {
    let active = true;
    run.current()
      .then((data) => active && setState({ data, loading: false, error: '' }))
      .catch((error) => active && setState((s) => ({ data: s.data, loading: false, error: errMsg(error, 'Could not load.') })));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, tick, ...deps]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}

/** Runs an async action with a busy flag and a toast for success / failure. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const act = useCallback(async (fn, success) => {
    setBusy(true);
    try {
      const result = await fn();
      if (success) toast.success(typeof success === 'function' ? success(result) : success);
      return { ok: true, result };
    } catch (error) {
      toast.error(errMsg(error));
      return { ok: false };
    } finally {
      setBusy(false);
    }
  }, []);
  return [busy, act];
}

export function Empty({ children = 'Nothing here yet.' }) {
  return <p className="rounded-2xl border border-dashed border-brand-200 bg-white/60 px-4 py-8 text-center text-sm text-stone-500">{children}</p>;
}

export function Loading() {
  return <p className="px-2 py-6 text-center text-sm text-stone-500">Loading…</p>;
}

/** Wraps a wide table so it scrolls sideways on phones instead of breaking the page. */
export function TableWrap({ children }) {
  return <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white">{children}</div>;
}
export const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500 whitespace-nowrap';
export const td = 'px-3 py-2.5 align-top text-sm';
