import { useMemo, useState } from 'react';
import { updateHomepageLayout } from '../../../services/site/siteApi.js';
import BannerDestinationPicker from '../BannerDestinationPicker.jsx';
import { Field, ImagePicker, OrderButtons, SaveButton, SectionCard, inputCls, move, useSave } from './shared.jsx';

let nextId = 0;
const withId = (c) => ({ ...c, uid: `c${(nextId += 1)}` });
const linkFor = (name) => `/products?category=${encodeURIComponent(name)}`;

export default function CategoriesEditor({ settings, products }) {
  const [heading, setHeading] = useState(settings?.headings?.categories || 'Luxury Categories');
  const [items, setItems] = useState(() => (settings?.featuredCategories || []).map(withId));
  const [saving, save] = useSave();
  const names = useMemo(() => [...new Set(products.map((p) => String(p.category || '').trim()).filter(Boolean))].sort(), [products]);
  const unused = names.filter((n) => !items.some((i) => i.name === n));

  const set = (index, patch) => setItems((l) => l.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const add = (name) => setItems((l) => [...l, withId({ name, image: '', link: '' })]);

  return (
    <SectionCard title="Luxury Categories" hint="Choose the category tiles, their pictures and their order. With no tiles listed, every product category is shown automatically.">
      <Field label="Section heading"><input className={inputCls} maxLength={60} value={heading} onChange={(e) => setHeading(e.target.value)} /></Field>

      {items.map((item, index) => (
        <div key={item.uid} className="space-y-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1"><Field label={`Tile ${index + 1} name`}><input className={inputCls} maxLength={60} value={item.name} onChange={(e) => set(index, { name: e.target.value })} /></Field></div>
            <OrderButtons index={index} count={items.length} name={item.name || 'category'} onMove={(step) => setItems((l) => move(l, index, step))} onRemove={() => setItems((l) => l.filter((_, i) => i !== index))} />
          </div>
          <ImagePicker value={item.image} onChange={(image) => set(index, { image })} emptyText="From a product" />
          <div className="space-y-1 text-sm font-medium text-stone-700">
            <span>Clicking the tile opens</span>
            <BannerDestinationPicker value={item.link || linkFor(item.name)} onChange={(link) => set(index, { link })} />
          </div>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        {unused.map((name) => (
          <button key={name} type="button" onClick={() => add(name)} className="rounded-full border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">+ {name}</button>
        ))}
        <button type="button" onClick={() => add('New category')} className="rounded-full border border-dashed border-brand-300 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">+ Custom tile</button>
      </div>

      <SaveButton saving={saving} onClick={() => save(() => updateHomepageLayout({ headings: { categories: heading }, featuredCategories: items.map(({ name, image, link }) => ({ name, image, link })) }), 'Categories saved.')}>Save categories</SaveButton>
    </SectionCard>
  );
}
