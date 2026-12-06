import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../../components/live/Live.jsx';
import { listAdminProducts, updateAdminProduct } from '../../services/products/adminProductsApi.js';

function statusClass(stock) {
  if (stock <= 0) return 'bg-red-100 text-red-700';
  if (stock <= 10) return 'bg-amber-100 text-amber-700';
  return 'bg-green-100 text-green-700';
}

function statusLabel(stock) {
  if (stock <= 0) return 'Out of stock';
  if (stock <= 10) return 'Low stock';
  return 'In stock';
}

/** Lowest stock across the base stock and every weight variant, plus which one it is. */
function worstStock(product) {
  let worst = { stock: Number(product.stock || 0), where: '' };
  for (const variant of product.variants || []) {
    const stock = Number(variant.stock || 0);
    if (stock < worst.stock) worst = { stock, where: variant.weight };
  }
  return worst;
}

export default function AdminInventoryPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all');

  async function loadInventory() {
    try {
      const data = await listAdminProducts();
      setProducts(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Failed to load inventory.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }

  const liveVersion = useLiveVersion();
  useEffect(() => {
    loadInventory();
  }, [liveVersion]);

  const totals = useMemo(() => {
    const out = products.filter((p) => worstStock(p).stock <= 0).length;
    const low = products.filter((p) => worstStock(p).stock > 0 && worstStock(p).stock <= 10).length;
    return { total: products.length, out, low };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const stock = worstStock(p).stock;
      const searchMatch = !q || p.name?.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q);
      const stockMatch =
        stockFilter === 'all' ||
        (stockFilter === 'in' && stock > 10) ||
        (stockFilter === 'low' && stock > 0 && stock <= 10) ||
        (stockFilter === 'out' && stock <= 0);
      return searchMatch && stockMatch;
    });
  }, [products, search, stockFilter]);

  async function saveStock(product, nextStock, nextVariants) {
    const productId = String(product._id);
    setSavingId(productId);
    try {
      const body = new FormData();
      body.append('stock', String(Math.max(0, Number(nextStock || 0))));
      body.append(
        'variants',
        JSON.stringify(
          (nextVariants || []).map((variant) => ({
            weight: String(variant.weight || '').trim(),
            price: Number(variant.price || 0),
            stock: Math.max(0, Number(variant.stock || 0))
          }))
        )
      );

      const updated = await updateAdminProduct(productId, body);
      setProducts((current) =>
        current.map((item) => (String(item._id) === productId ? updated : item))
      );
      toast.success('Inventory updated.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to update inventory.');
    } finally {
      setSavingId('');
    }
  }

  return (
    <section className="space-y-5 pb-20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-3xl font-semibold text-brand-900">Inventory</h2>
          <p className="mt-1 text-sm text-brand-600">Track stock and update quantities product-wise.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-brand-100 px-3 py-1 text-brand-700">Total: {totals.total}</span>
          <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">Low: {totals.low}</span>
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">Out: {totals.out}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by product or category"
          className="h-10 min-w-[240px] rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:ring-2 focus:ring-brand-400"
        />
        {[
          { key: 'all', label: 'All' },
          { key: 'in', label: 'In stock' },
          { key: 'low', label: 'Low stock' },
          { key: 'out', label: 'Out of stock' }
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            data-ro-ok
            onClick={() => setStockFilter(f.key)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              stockFilter === f.key
                ? 'bg-brand-800 text-white'
                : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {loading ? (
          Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="skeleton-shimmer h-16 rounded-2xl" />
          ))
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-brand-200 bg-white p-10 text-center text-sm text-brand-500">
            No inventory items match your filters.
          </div>
        ) : (
          filteredProducts.map((product) => {
            const productId = String(product._id);
            const variants = Array.isArray(product.variants) ? product.variants : [];
            return (
              <article
                key={productId}
                className="rounded-2xl border border-brand-200/70 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-[260px]">
                    <p className="text-base font-semibold text-brand-900">{product.name}</p>
                    <p className="text-xs text-brand-600">{product.category}</p>
                    <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(worstStock(product).stock)}`}>
                      {statusLabel(worstStock(product).stock)}
                      {worstStock(product).stock <= 10 && worstStock(product).where ? ` · ${worstStock(product).where}` : ''}
                    </span>
                  </div>

                  <div className="flex items-end gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-brand-600">
                      Base stock
                      <input
                        type="number"
                        min={0}
                        value={product.stock ?? 0}
                        onChange={(e) => {
                          const value = Math.max(0, Number(e.target.value || 0));
                          setProducts((current) =>
                            current.map((item) =>
                              String(item._id) === productId ? { ...item, stock: value } : item
                            )
                          );
                        }}
                        className="mt-1 block h-9 w-24 rounded-lg border border-brand-200 px-2 text-sm"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={savingId === productId}
                      onClick={() => saveStock(product, product.stock, variants)}
                      className="rounded-lg bg-brand-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {savingId === productId ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>

                {variants.length > 0 && (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="text-left text-xs uppercase tracking-wide text-brand-600">
                          <th className="pb-2">Variant</th>
                          <th className="pb-2">Price</th>
                          <th className="pb-2">Stock</th>
                          <th className="pb-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {variants.map((variant, idx) => (
                          <tr key={`${productId}-${idx}`} className="border-t border-brand-100">
                            <td className="py-2 font-medium text-brand-900">{variant.weight}</td>
                            <td className="py-2 text-brand-700">Rs. {variant.price}</td>
                            <td className="py-2">
                              <input
                                type="number"
                                min={0}
                                value={variant.stock ?? 0}
                                onChange={(e) => {
                                  const nextStock = Math.max(0, Number(e.target.value || 0));
                                  setProducts((current) =>
                                    current.map((item) => {
                                      if (String(item._id) !== productId) return item;
                                      const nextVariants = [...(item.variants || [])];
                                      nextVariants[idx] = { ...nextVariants[idx], stock: nextStock };
                                      return { ...item, variants: nextVariants };
                                    })
                                  );
                                }}
                                className="h-8 w-20 rounded-md border border-brand-200 px-2 text-sm"
                              />
                            </td>
                            <td className="py-2">
                              <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusClass(Number(variant.stock || 0))}`}>
                                {statusLabel(Number(variant.stock || 0))}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-2">
                      <button
                        type="button"
                        disabled={savingId === productId}
                        onClick={() => {
                          const fresh = products.find((p) => String(p._id) === productId);
                          saveStock(fresh || product, (fresh || product).stock, (fresh || product).variants || []);
                        }}
                        className="rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700"
                      >
                        Save Variant Stocks
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
