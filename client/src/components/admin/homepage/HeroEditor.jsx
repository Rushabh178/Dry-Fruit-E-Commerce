import { useState } from 'react';
import { updateHeroSettings } from '../../../services/site/siteApi.js';
import BannerDestinationPicker from '../BannerDestinationPicker.jsx';
import { Field, SaveButton, SectionCard, inputCls, useSave } from './shared.jsx';

export default function HeroEditor({ settings }) {
  const hero = settings?.hero || {};
  const [form, setForm] = useState({
    eyebrow: hero.eyebrow ?? 'Premium Organic Dry Fruits',
    title: hero.title || '',
    subtitle: hero.subtitle || '',
    ctaText: hero.ctaText || '',
    ctaLink: hero.ctaLink || '/products',
    secondaryCtaText: hero.secondaryCtaText || '',
    secondaryCtaLink: hero.secondaryCtaLink || '#offers'
  });
  const [current, setCurrent] = useState(hero.image || '');
  const [file, setFile] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, save] = useSave();
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (file) fd.append('image', file);
    else if (removeImage) fd.append('removeImage', 'true');
    const updated = await save(() => updateHeroSettings(fd), 'Hero banner saved.');
    if (updated) {
      setCurrent(updated.hero?.image || '');
      setFile(null);
      setRemoveImage(false);
    }
  }

  return (
    <SectionCard title="Hero Banner" hint="The large banner at the top of the homepage. Extra promotional banners with start and end dates are on the Banners page.">
      <Field label="Small label above the title" hint="Leave empty to hide it."><input className={inputCls} maxLength={60} value={form.eyebrow} onChange={set('eyebrow')} /></Field>
      <Field label="Title"><input className={inputCls} value={form.title} onChange={set('title')} /></Field>
      <Field label="Subtitle"><textarea rows={2} className={`${inputCls} h-auto py-2`} value={form.subtitle} onChange={set('subtitle')} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Main button text"><input className={inputCls} value={form.ctaText} onChange={set('ctaText')} /></Field>
          <div className="space-y-1 text-sm font-medium text-stone-700">
            <span>Main button opens</span>
            <BannerDestinationPicker value={form.ctaLink} onChange={(ctaLink) => setForm((f) => ({ ...f, ctaLink }))} />
          </div>
        </div>
        <div className="space-y-2">
          <Field label="Second button text" hint="Leave empty to hide the button."><input className={inputCls} value={form.secondaryCtaText} onChange={set('secondaryCtaText')} /></Field>
          <div className="space-y-1 text-sm font-medium text-stone-700">
            <span>Second button opens</span>
            <BannerDestinationPicker value={form.secondaryCtaLink} onChange={(secondaryCtaLink) => setForm((f) => ({ ...f, secondaryCtaLink }))} />
            <span className="block text-xs font-normal text-stone-500">Custom link “#offers” scrolls down to the offer cards.</span>
          </div>
        </div>
      </div>
      <Field label="Picture">
        <input type="file" accept="image/*" className="block w-full text-sm" onChange={(e) => { setFile(e.target.files?.[0] || null); setRemoveImage(false); }} />
      </Field>
      {current && !file && !removeImage ? (
        <div className="flex items-center gap-3">
          <img src={current} alt="Current hero" className="h-24 w-40 rounded-xl border border-brand-100 object-cover" />
          <button type="button" onClick={() => setRemoveImage(true)} className="text-xs font-semibold text-rose-700 underline">Use the default picture</button>
        </div>
      ) : null}
      {removeImage ? <p className="text-xs text-stone-600">The default picture will be used after you save.</p> : null}
      <SaveButton saving={saving} onClick={submit}>Save hero banner</SaveButton>
    </SectionCard>
  );
}
