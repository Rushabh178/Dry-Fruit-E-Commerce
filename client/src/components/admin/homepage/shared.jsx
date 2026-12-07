import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp } from '../../motion/animations.js';
import { uploadHomepageImage } from '../../../services/site/siteApi.js';

export const inputCls = 'h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none focus:border-brand-500';
export const errText = (error, fallback) => error?.response?.data?.message || fallback;

/** Moves one item up (-1) or down (+1) in a list. */
export function move(list, index, step) {
  const to = index + step;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export function SectionCard({ title, hint, children }) {
  return (
    <motion.section variants={fadeUp} className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
      <h3 className="text-xl font-semibold text-brand-900">{title}</h3>
      {hint ? <p className="mt-1 text-sm text-stone-600">{hint}</p> : null}
      <div className="mt-4 space-y-3">{children}</div>
    </motion.section>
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

export function OrderButtons({ index, count, onMove, onRemove, name }) {
  const cls = 'h-8 w-8 rounded-full border border-brand-200 text-sm text-brand-800 hover:bg-brand-50 disabled:opacity-30';
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button type="button" aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(-1)} className={cls}>↑</button>
      <button type="button" aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(1)} className={cls}>↓</button>
      {onRemove ? <button type="button" aria-label={`Remove ${name}`} onClick={onRemove} className="h-8 w-8 rounded-full border border-rose-200 text-sm text-rose-700 hover:bg-rose-50">✕</button> : null}
    </div>
  );
}

/** Upload a picture, or leave it to the fallback. */
export function ImagePicker({ value, onChange, emptyText = 'No picture' }) {
  const [busy, setBusy] = useState(false);
  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      onChange(await uploadHomepageImage(file));
    } catch (error) {
      toast.error(errText(error, 'Could not upload the image.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-3">
      {value ? <img src={value} alt="" className="h-16 w-24 rounded-xl border border-brand-100 object-cover" /> : <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-dashed border-brand-200 px-1 text-center text-[11px] text-stone-500">{emptyText}</div>}
      <label className="cursor-pointer rounded-full border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">
        {busy ? 'Uploading…' : value ? 'Change picture' : 'Upload picture'}
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} />
      </label>
      {value ? <button type="button" onClick={() => onChange('')} className="text-xs font-semibold text-rose-700 underline">Remove</button> : null}
    </div>
  );
}

export function SaveButton({ saving, children, ...props }) {
  return (
    <button type="button" disabled={saving} className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60" {...props}>
      {saving ? 'Saving…' : children}
    </button>
  );
}

/** Saves part of the homepage and reports what happened. */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const save = async (fn, success) => {
    setSaving(true);
    try {
      const result = await fn();
      toast.success(success);
      return result;
    } catch (error) {
      toast.error(errText(error, 'Could not save.'));
      return null;
    } finally {
      setSaving(false);
    }
  };
  return [saving, save];
}
