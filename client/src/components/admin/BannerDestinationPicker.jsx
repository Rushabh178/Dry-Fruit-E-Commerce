import { useEffect, useMemo, useState } from 'react';
import { listProducts } from '../../services/products/productsApi.js';

const STANDARD_CATEGORIES = ['Nuts', 'Dried Fruits', 'Gift Boxes'];

const FIXED_PAGES = [
  { value: '/products', label: 'All products (shop)' },
  { value: '/account/coupons', label: 'My coupons' },
  { value: '/wishlist', label: 'Wishlist' },
  { value: '/cart', label: 'Cart' },
  { value: '/orders', label: 'My orders' }
];

/** Turns a stored link back into { type, category, productId, custom } so editing shows the right choices. */
export function parseDestination(link) {
  const value = String(link || '').trim() || '/products';
  if (value === '/shop') return { type: 'page', page: '/products' };
  if (FIXED_PAGES.some((p) => p.value === value)) return { type: 'page', page: value };
  const category = value.match(/^\/products\?category=(.+)$/);
  if (category) return { type: 'category', category: decodeURIComponent(category[1]) };
  const product = value.match(/^\/product\/([a-f0-9]{24})$/i);
  if (product) return { type: 'product', productId: product[1] };
  return { type: 'custom', custom: value };
}

export function describeDestination(link, products = []) {
  const d = parseDestination(link);
  if (d.type === 'page') return FIXED_PAGES.find((p) => p.value === d.page)?.label || d.page;
  if (d.type === 'category') return `Category: ${d.category}`;
  if (d.type === 'product') return `Product: ${products.find((p) => String(p._id) === d.productId)?.name || d.productId}`;
  return d.custom;
}

/**
 * "Where should this banner take people?" — a dropdown instead of typing a URL.
 * `value` / `onChange` carry the final link string, e.g. "/products?category=Nuts" or "/product/<id>".
 */
export default function BannerDestinationPicker({ value, onChange }) {
  const [products, setProducts] = useState([]);
  const parsed = useMemo(() => parseDestination(value), [value]);
  const [type, setType] = useState(parsed.type === 'page' ? parsed.page : parsed.type);

  useEffect(() => {
    listProducts()
      .then((data) => setProducts(Array.isArray(data) ? data : []))
      .catch(() => setProducts([]));
  }, []);

  const categories = useMemo(() => {
    const seen = new Map();
    [...STANDARD_CATEGORIES, ...products.map((p) => String(p.category || '').trim())]
      .filter(Boolean)
      .forEach((c) => { if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c); });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [products]);

  const pickType = (next) => {
    setType(next);
    if (next === 'category') onChange(`/products?category=${encodeURIComponent(categories[0] || STANDARD_CATEGORIES[0])}`);
    else if (next === 'product') onChange(products[0] ? `/product/${products[0]._id}` : '/products');
    else if (next === 'custom') onChange(parsed.type === 'custom' ? parsed.custom : '/');
    else onChange(next);
  };

  const fieldCls = 'h-10 w-full rounded-xl border border-brand-200 bg-brand-50/80 px-3 text-sm';

  return (
    <div className="space-y-2">
      <select value={type} onChange={(e) => pickType(e.target.value)} className={fieldCls} aria-label="Banner destination">
        <optgroup label="Pages">
          {FIXED_PAGES.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </optgroup>
        <optgroup label="Products">
          <option value="category">A product category…</option>
          <option value="product">A specific product…</option>
        </optgroup>
        <option value="custom">Custom link…</option>
      </select>

      {type === 'category' ? (
        <select
          value={parsed.type === 'category' ? parsed.category : categories[0] || ''}
          onChange={(e) => onChange(`/products?category=${encodeURIComponent(e.target.value)}`)}
          className={fieldCls}
          aria-label="Category"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      ) : null}

      {type === 'product' ? (
        <select
          value={parsed.type === 'product' ? parsed.productId : ''}
          onChange={(e) => onChange(`/product/${e.target.value}`)}
          className={fieldCls}
          aria-label="Product"
        >
          {products.length === 0 ? <option value="">No products yet</option> : null}
          {products.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
      ) : null}

      {type === 'custom' ? (
        <input
          type="text"
          value={parsed.type === 'custom' ? parsed.custom : value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/products?category=Nuts or https://…"
          className={fieldCls}
        />
      ) : null}

      <p className="text-xs text-stone-500">Opens: <span className="font-mono">{value || '/products'}</span></p>
    </div>
  );
}
