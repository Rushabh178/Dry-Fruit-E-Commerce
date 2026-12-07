import { useState } from 'react';
import { updateHomepageLayout } from '../../../services/site/siteApi.js';
import BannerDestinationPicker from '../BannerDestinationPicker.jsx';
import { Field, ImagePicker, OrderButtons, SaveButton, SectionCard, inputCls, move, useSave } from './shared.jsx';

let nextId = 0;
const withId = (c) => ({ badge: '', title: '', description: '', image: '', ctaText: '', ctaLink: '', isActive: true, ...c, uid: `o${(nextId += 1)}` });

export default function OffersEditor({ settings }) {
  const [heading, setHeading] = useState(settings?.headings?.offers || 'Exclusive Offers');
  const [cards, setCards] = useState(() => (settings?.offerCards || []).map(withId));
  const [saving, save] = useSave();
  const set = (index, patch) => setCards((l) => l.map((c, i) => (i === index ? { ...c, ...patch } : c)));

  return (
    <SectionCard title="Offer Cards" hint="Up to 8 cards, shown in this order. Untick “Show” to keep a card for later.">
      <Field label="Section heading"><input className={inputCls} maxLength={60} value={heading} onChange={(e) => setHeading(e.target.value)} /></Field>

      {cards.map((card, index) => (
        <div key={card.uid} className="space-y-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-3">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-brand-900">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={card.isActive} onChange={(e) => set(index, { isActive: e.target.checked })} />
              Show card {index + 1}
            </label>
            <OrderButtons index={index} count={cards.length} name={card.title || 'offer'} onMove={(step) => setCards((l) => move(l, index, step))} onRemove={() => setCards((l) => l.filter((_, i) => i !== index))} />
          </div>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <Field label="Label"><input className={inputCls} maxLength={30} value={card.badge} onChange={(e) => set(index, { badge: e.target.value })} placeholder="Limited" /></Field>
            <Field label="Title"><input className={inputCls} maxLength={80} value={card.title} onChange={(e) => set(index, { title: e.target.value })} placeholder="Festive Gift Trunk" /></Field>
          </div>
          <Field label="Description"><input className={inputCls} maxLength={240} value={card.description} onChange={(e) => set(index, { description: e.target.value })} /></Field>
          <ImagePicker value={card.image} onChange={(image) => set(index, { image })} emptyText="Optional" />
          <Field label="Button text" hint="Leave empty for no button."><input className={inputCls} maxLength={40} value={card.ctaText} onChange={(e) => set(index, { ctaText: e.target.value })} placeholder="Shop now" /></Field>
          {card.ctaText ? (
            <div className="space-y-1 text-sm font-medium text-stone-700">
              <span>The button opens</span>
              <BannerDestinationPicker value={card.ctaLink || '/products'} onChange={(ctaLink) => set(index, { ctaLink })} />
            </div>
          ) : null}
        </div>
      ))}

      {cards.length < 8 ? <button type="button" onClick={() => setCards((l) => [...l, withId({})])} className="rounded-full border border-dashed border-brand-300 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">+ Add offer card</button> : null}
      <div><SaveButton saving={saving} onClick={() => save(() => updateHomepageLayout({ headings: { offers: heading }, offerCards: cards.map(({ uid, _id, ...c }) => c) }), 'Offer cards saved.')}>Save offer cards</SaveButton></div>
    </SectionCard>
  );
}
