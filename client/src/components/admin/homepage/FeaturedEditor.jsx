import { useMemo, useState } from 'react';
import { updateHomepageLayout } from '../../../services/site/siteApi.js';
import { Field, OrderButtons, SaveButton, SectionCard, inputCls, move, useSave } from './shared.jsx';

const MAX = 12;

export default function FeaturedEditor({ settings, products }) {
  const [heading, setHeading] = useState(settings?.headings?.featuredProducts || 'Featured Selections');
  const [ids, setIds] = useState(() => settings?.featuredProductIds || []);
  const [query, setQuery] = useState('');
  const [saving, save] = useSave();
  const byId = useMemo(() => new Map(products.map((p) => [String(p._id), p])), [products]);
  const chosen = ids.filter((id) => byId.has(id));
  const matches = products
    .filter((p) => !chosen.includes(String(p._id)) && `${p.name} ${p.category}`.toLowerCase().includes(query.trim().toLowerCase()))
    .slice(0, 8);

  return (
    <SectionCard title="Featured Products" hint={`Pick up to ${MAX} products; they appear in this order (1 is first). With none picked, products marked “featured” are shown.`}>
      <Field label="Section heading"><input className={inputCls} maxLength={60} value={heading} onChange={(e) => setHeading(e.target.value)} /></Field>

      {chosen.length ? (
        <ol className="space-y-2">
          {chosen.map((id, index) => {
            const product = byId.get(id);
            return (
              <li key={id} className="flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-2">
                <span className="w-6 text-center text-sm font-bold text-brand-800">{index + 1}</span>
                {product.image ? <img src={product.image} alt="" className="h-10 w-10 rounded-lg object-cover" /> : null}
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-brand-900">{product.name}<span className="ml-2 text-xs text-stone-500">{product.category}</span></span>
                <OrderButtons index={index} count={chosen.length} name={product.name} onMove={(step) => setIds(move(chosen, index, step))} onRemove={() => setIds(chosen.filter((x) => x !== id))} />
              </li>
            );
          })}
        </ol>
      ) : <p className="rounded-2xl border border-dashed border-brand-200 p-3 text-sm text-stone-600">No products picked yet.</p>}

      {chosen.length < MAX ? (
        <div className="space-y-2">
          <input type="search" aria-label="Search products to add" className={inputCls} placeholder="Search products to add…" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {matches.map((p) => (
              <button key={p._id} type="button" onClick={() => setIds([...chosen, String(p._id)])} className="rounded-full border border-brand-200 px-3 py-1.5 text-xs font-semibold text-brand-800 hover:bg-brand-50">+ {p.name}</button>
            ))}
          </div>
        </div>
      ) : null}

      <SaveButton saving={saving} onClick={() => save(() => updateHomepageLayout({ headings: { featuredProducts: heading }, featuredProductIds: chosen }), 'Featured products saved.')}>Save featured products</SaveButton>
    </SectionCard>
  );
}
