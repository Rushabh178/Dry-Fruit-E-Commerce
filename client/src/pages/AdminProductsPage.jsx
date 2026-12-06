import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../components/live/Live.jsx';
import { SkeletonRow } from '../components/loaders/SkeletonCard.jsx';
import { getHomepageSettings, updateProductDefaults } from '../services/site/siteApi.js';
import {
  createAdminProduct,
  deleteAdminProduct,
  listAdminProducts,
  updateAdminProduct
} from '../services/products/adminProductsApi.js';

const INITIAL_FORM = {
  name: '',
  price: '',
  discount: '0',
  stock: '',
  category: '',
  description: '',
  rating: '0',
  reviewsCount: '0',
  featured: false,
  showStock: false,
  showStockBelow: '10',
  gstRate: '',
  hsnCode: '',
  benefits: '',
  storageInstructions: '',
  deliveryInfo: '',
  variants: [] // [{ weight, price, stock }]
};

const STANDARD_CATEGORIES = ['Nuts', 'Dried Fruits', 'Gift Boxes'];
const ADD_NEW = '__add_new__';

const linesOf = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : '₹0';
}

function AdminProductsPage() {
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(INITIAL_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');

  const isEditing = Boolean(editingId);
  const liveVersion = useLiveVersion();
  const [defaults, setDefaults] = useState({ deliveryInfo: '', storageInstructions: '' });
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [showDefaults, setShowDefaults] = useState(false);

  useEffect(() => {
    getHomepageSettings()
      .then((site) => {
        const d = site?.productDefaults || {};
        setDefaults({
          deliveryInfo: (d.deliveryInfo || []).join('\n'),
          storageInstructions: (d.storageInstructions || []).join('\n')
        });
      })
      .catch(() => {});
  }, []);

  const saveDefaults = async () => {
    setSavingDefaults(true);
    try {
      await updateProductDefaults({
        deliveryInfo: linesOf(defaults.deliveryInfo),
        storageInstructions: linesOf(defaults.storageInstructions)
      });
      toast.success('Saved — applies to every product without its own text.');
    } catch (requestError) {
      toast.error(requestError?.response?.data?.message || 'Unable to save defaults.');
    } finally {
      setSavingDefaults(false);
    }
  };

  // One standard list: built-in categories + any already used by products (case-insensitive, no duplicates).
  const categoryOptions = useMemo(() => {
    const seen = new Map();
    [...STANDARD_CATEGORIES, ...products.map((p) => String(p.category || '').trim()), form.category.trim()]
      .filter(Boolean)
      .forEach((c) => { if (!seen.has(c.toLowerCase())) seen.set(c.toLowerCase(), c); });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [products, form.category]);

  const sortedProducts = useMemo(
    () => [...products].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    [products]
  );

  useEffect(() => {
    let mounted = true;

    listAdminProducts()
      .then((data) => {
        if (!mounted) return;
        setProducts(Array.isArray(data) ? data : []);
        setError('');
      })
      .catch(() => {
        if (!mounted) return;
        setError('Unable to load products.');
      })
      .finally(() => {
        if (mounted) {
          setIsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [liveVersion]);

  const setField = (field) => (event) => {
    const value = field === 'featured' || field === 'showStock' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setShowForm(false);
    setAddingCategory(false);
    setEditingId('');
    setForm(INITIAL_FORM);
    setImageFile(null);
    setImagePreview('');
  };

  const openNew = () => {
    setAddingCategory(false);
    setEditingId('');
    setForm(INITIAL_FORM);
    setImageFile(null);
    setImagePreview('');
    setShowForm(true);
  };

  const startEdit = (product) => {
    setAddingCategory(false);
    setShowForm(true);
    setEditingId(String(product._id));
    setForm({
      name: product.name || '',
      price: String(product.price ?? ''),
      discount: String(product.discount ?? 0),
      stock: String(product.stock ?? ''),
      category: product.category || '',
      description: product.description || '',
      rating: String(product.rating ?? 0),
      reviewsCount: String(product.reviewsCount ?? 0),
      featured: Boolean(product.featured),
      showStock: Boolean(product.showStock),
      showStockBelow: String(product.showStockBelow ?? 10),
      gstRate: product.gstRate === null || product.gstRate === undefined ? '' : String(product.gstRate),
      hsnCode: product.hsnCode || '',
      benefits: (product.benefits || []).join('\n'),
      storageInstructions: (product.storageInstructions || []).join('\n'),
      deliveryInfo: (product.deliveryInfo || []).join('\n'),
      variants: Array.isArray(product.variants) ? product.variants.map((v) => ({
        weight: v.weight || '',
        price: String(v.price ?? ''),
        stock: String(v.stock ?? '0')
      })) : []
    });
    setImageFile(null);
    setImagePreview(product.image || '');
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0] || null;
    setImageFile(file);
    if (file) {
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!isEditing && !imageFile) {
      toast.error('Please select an image to upload.');
      return;
    }

    setIsSaving(true);

    try {
      const formData = new FormData();
      formData.append('name', form.name.trim());
      formData.append('price', String(form.price).trim());
      formData.append('discount', String(form.discount).trim());
      formData.append('stock', String(form.stock).trim());
      const typedCategory = form.category.trim();
      const matched = categoryOptions.find((c) => c.toLowerCase() === typedCategory.toLowerCase());
      formData.append('category', matched || typedCategory);
      formData.append('description', form.description.trim());
      formData.append('rating', String(form.rating).trim());
      formData.append('reviewsCount', String(form.reviewsCount).trim());
      formData.append('featured', String(Boolean(form.featured)));
      formData.append('showStock', String(Boolean(form.showStock)));
      formData.append('showStockBelow', String(Math.max(1, Math.floor(Number(form.showStockBelow)) || 10)));
      formData.append('gstRate', String(form.gstRate).trim());
      formData.append('hsnCode', String(form.hsnCode).trim());
      formData.append('benefits', JSON.stringify(linesOf(form.benefits)));
      formData.append('storageInstructions', JSON.stringify(linesOf(form.storageInstructions)));
      formData.append('deliveryInfo', JSON.stringify(linesOf(form.deliveryInfo)));
      formData.append(
        'variants',
        JSON.stringify(
          (Array.isArray(form.variants) ? form.variants : [])
            .map((v) => ({
              weight: String(v.weight || '').trim(),
              price: Number(v.price),
              stock: Number(v.stock ?? 0)
            }))
            .filter((v) => v.weight && Number.isFinite(v.price) && Number.isFinite(v.stock))
        )
      );

      if (imageFile) {
        formData.append('image', imageFile);
      }

      const updatedProduct = isEditing
        ? await updateAdminProduct(editingId, formData)
        : await createAdminProduct(formData);

      setProducts((current) => {
        if (isEditing) {
          return current.map((product) =>
            String(product._id) === String(editingId) ? updatedProduct : product
          );
        }

        return [updatedProduct, ...current];
      });

      toast.success(isEditing ? 'Product updated.' : 'Product created.');
      resetForm();
    } catch (requestError) {
      toast.error(requestError?.response?.data?.message || 'Unable to save product.');
    } finally {
      setIsSaving(false);
    }
  };

  const removeProduct = async (productId) => {
    try {
      await deleteAdminProduct(productId);
      setProducts((current) => current.filter((product) => String(product._id) !== String(productId)));
      toast.success('Product deleted.');
    } catch (requestError) {
      toast.error(requestError?.response?.data?.message || 'Unable to delete product.');
    }
  };

  return (
    <section className="space-y-4 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-semibold text-brand-900">Admin Products</h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white"
        >
          + Add Product
        </button>
      </div>

      <article className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <button
          type="button"
          onClick={() => setShowDefaults((v) => !v)}
          aria-expanded={showDefaults}
          className="flex w-full items-center justify-between gap-3 text-left"
        >
          <span>
            <span className="block text-xl font-semibold text-brand-900">Product page text for all products</span>
            <span className="mt-1 block text-sm text-stone-500">
              Store-wide delivery &amp; storage text. A product can override it in its own form.
            </span>
          </span>
          <span className="shrink-0 rounded-full border border-brand-200 px-3 py-1 text-xs font-semibold text-brand-700">
            {showDefaults ? 'Hide' : 'Edit'}
          </span>
        </button>
        {showDefaults ? (<>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Delivery info (all products)</span>
            <textarea
              rows={5}
              value={defaults.deliveryInfo}
              onChange={(e) => setDefaults((d) => ({ ...d, deliveryInfo: e.target.value }))}
              className="w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 py-2 text-sm text-brand-900 outline-none"
            />
          </label>
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Storage instructions (all products)</span>
            <textarea
              rows={5}
              value={defaults.storageInstructions}
              onChange={(e) => setDefaults((d) => ({ ...d, storageInstructions: e.target.value }))}
              className="w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 py-2 text-sm text-brand-900 outline-none"
            />
          </label>
        </div>
        <button
          type="button"
          onClick={saveDefaults}
          disabled={savingDefaults}
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white disabled:opacity-70"
        >
          {savingDefaults ? 'Saving...' : 'Save for all products'}
        </button>
        </>) : null}
      </article>

      <div>
        <article className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
          <h3 className="text-xl font-semibold text-brand-900">Product Catalog</h3>

          {error ? <p className="mt-3 text-sm font-medium text-rose-700">{error}</p> : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-brand-700">
                  <th className="pb-2 pr-3 font-semibold">Image</th>
                  <th className="pb-2 pr-3 font-semibold">Product</th>
                  <th className="pb-2 pr-3 font-semibold">Category</th>
                  <th className="pb-2 pr-3 font-semibold">Price</th>
                  <th className="pb-2 pr-3 font-semibold">Stock</th>
                  <th className="pb-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading
                  ? Array.from({ length: 5 }).map((_, index) => <SkeletonRow key={`product-row-${index}`} cols={6} />)
                  : sortedProducts.map((product) => (
                      <tr key={product._id} className="border-b border-brand-50 last:border-0">
                        <td className="py-3 pr-3">
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-12 w-12 rounded-xl border border-brand-100 object-cover"
                          />
                        </td>
                        <td className="py-3 pr-3 font-medium text-brand-900">{product.name}</td>
                        <td className="py-3 pr-3 text-stone-700">{product.category}</td>
                        <td className="py-3 pr-3 text-stone-700">{formatCurrency(product.price)}</td>
                        <td className="py-3 pr-3 text-stone-700">{product.stock}</td>
                        <td className="py-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEdit(product)}
                              className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-700"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => removeProduct(product._id)}
                              className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </article>

        {showForm ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/40" onMouseDown={(e) => { if (e.target === e.currentTarget) resetForm(); }}>
        <form onSubmit={handleSubmit} className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-brand-100 px-5 py-4">
            <h3 className="text-xl font-semibold text-brand-900">{isEditing ? 'Edit Product' : 'Add Product'}</h3>
            <button type="button" onClick={resetForm} aria-label="Close" className="rounded-full border border-brand-200 px-3 py-1 text-sm font-semibold text-brand-700">✕</button>
          </div>
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-600">Basics</p>
          <div className="grid gap-3 sm:grid-cols-2">
          {[
            { field: 'name', label: 'Name' },
            { field: 'category', label: 'Category' },
            { field: 'price', label: 'Price', type: 'number' },
            { field: 'discount', label: 'Offer (%)', type: 'number' },
            { field: 'stock', label: 'Stock', type: 'number' },
            { field: 'rating', label: 'Rating', type: 'number' },
            { field: 'reviewsCount', label: 'Reviews Count', type: 'number' }
          ].map(({ field, label, type = 'text' }) => field === 'category' ? (
            <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
              <span>{label}</span>
              {addingCategory ? (
                <div className="flex gap-2">
                  <input
                    autoFocus
                    value={form.category}
                    onChange={setField('category')}
                    placeholder="New category name"
                    className="h-11 w-full min-w-0 rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                  />
                  <button type="button" onClick={() => { setAddingCategory(false); setForm((f) => ({ ...f, category: '' })); }}
                    className="rounded-full border border-brand-200 px-3 text-xs font-semibold text-brand-700">Cancel</button>
                </div>
              ) : (
                <select
                  required
                  value={form.category}
                  onChange={(e) => {
                    if (e.target.value === ADD_NEW) { setAddingCategory(true); setForm((f) => ({ ...f, category: '' })); }
                    else setForm((f) => ({ ...f, category: e.target.value }));
                  }}
                  className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                >
                  <option value="" disabled>Select category</option>
                  {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                  <option value={ADD_NEW}>+ Add new category…</option>
                </select>
              )}
            </label>
          ) : (
            <label key={field} className={`block space-y-1 text-sm font-medium text-stone-700 ${field === 'name' ? 'sm:col-span-2' : ''}`}>
              <span>{label}</span>
              <input
                type={type}
                value={form[field]}
                onChange={setField(field)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              />
            </label>
          ))}
          </div>

          <p className="pt-2 text-xs font-semibold uppercase tracking-[0.12em] text-brand-600">Product page text</p>
          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={setField('description')}
              className="w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 py-2 text-sm text-brand-900 outline-none"
            />
          </label>

          {[
            { field: 'benefits', label: 'Benefits', hint: 'One per line. Leave blank for automatic text based on the category.' },
            { field: 'storageInstructions', label: 'Storage instructions', hint: 'One per line. Blank = the store-wide text above.' },
            { field: 'deliveryInfo', label: 'Delivery info', hint: 'One per line. Blank = the store-wide text above.' }
          ].map(({ field, label, hint }) => (
            <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
              <span>{label}</span>
              <textarea
                rows={3}
                value={form[field]}
                onChange={setField(field)}
                className="w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 py-2 text-sm text-brand-900 outline-none"
              />
              <span className="block text-xs font-normal text-stone-500">{hint}</span>
            </label>
          ))}

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Image Upload</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="block w-full text-sm text-stone-700"
            />
          </label>

          {imagePreview ? (
            <img src={imagePreview} alt="Selected preview" className="h-24 w-24 rounded-2xl border border-brand-100 object-cover" />
          ) : null}

          <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700">
            <input
              type="checkbox"
              checked={Boolean(form.featured)}
              onChange={setField('featured')}
              className="h-4 w-4 accent-brand-700"
            />
            Featured product
          </label>

          <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={Boolean(form.showStock)}
                onChange={setField('showStock')}
                className="h-4 w-4 accent-brand-700"
              />
              Show "Only N left" to customers (creates scarcity)
            </label>
            <p className="mt-1 text-xs text-stone-500">
              Off by default: customers never see stock numbers, only "Sold out" when it reaches 0.
            </p>
            {form.showStock ? (
              <label className="mt-2 flex items-center gap-2 text-sm text-stone-700">
                <span>Start showing when stock is</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={form.showStockBelow}
                  onChange={setField('showStockBelow')}
                  className="h-9 w-20 rounded-xl border border-brand-200 bg-white px-2 text-sm outline-none"
                />
                <span>or fewer</span>
              </label>
            ) : null}
          </div>

          <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-3">
            <p className="text-sm font-medium text-stone-700">Tax (for customer invoices)</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-stone-700">
                <span className="mb-1 block">GST rate</span>
                <select value={form.gstRate} onChange={setField('gstRate')} className="h-10 w-full rounded-xl border border-brand-200 bg-white px-2 text-sm outline-none">
                  <option value="">Use the store default</option>
                  {[0, 0.25, 3, 5, 12, 18, 28].map((r) => <option key={r} value={r}>{r}%</option>)}
                </select>
              </label>
              <label className="block text-sm text-stone-700">
                <span className="mb-1 block">HSN code</span>
                <input inputMode="numeric" maxLength={8} value={form.hsnCode} onChange={setField('hsnCode')} placeholder="e.g. 080212" className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm outline-none" />
              </label>
            </div>
            <p className="mt-1 text-xs text-stone-500">Prices are treated as GST-inclusive. The store default and your GSTIN are in Finance → Business settings.</p>
          </div>

          {/* Weight Variants */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-brand-900">Weight Variants</span>
              <button
                type="button"
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    variants: [...f.variants, { weight: '', price: '', stock: '0' }]
                  }))
                }
                className="rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
              >
                + Add Variant
              </button>
            </div>
            {form.variants.map((v, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="e.g. 250g"
                  value={v.weight}
                  onChange={(e) =>
                    setForm((f) => {
                      const variants = [...f.variants];
                      variants[idx] = { ...variants[idx], weight: e.target.value };
                      return { ...f, variants };
                    })
                  }
                  className="h-9 w-20 rounded-xl border border-brand-200 bg-brand-50/70 px-2 text-xs text-brand-900 outline-none"
                />
                <input
                  type="number"
                  placeholder="Price"
                  value={v.price}
                  onChange={(e) =>
                    setForm((f) => {
                      const variants = [...f.variants];
                      variants[idx] = { ...variants[idx], price: e.target.value };
                      return { ...f, variants };
                    })
                  }
                  className="h-9 w-20 rounded-xl border border-brand-200 bg-brand-50/70 px-2 text-xs text-brand-900 outline-none"
                />
                <input
                  type="number"
                  placeholder="Stock"
                  value={v.stock}
                  onChange={(e) =>
                    setForm((f) => {
                      const variants = [...f.variants];
                      variants[idx] = { ...variants[idx], stock: e.target.value };
                      return { ...f, variants };
                    })
                  }
                  className="h-9 w-20 rounded-xl border border-brand-200 bg-brand-50/70 px-2 text-xs text-brand-900 outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      variants: f.variants.filter((_, i) => i !== idx)
                    }))
                  }
                  className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  ✕
                </button>
              </div>
            ))}
            {form.variants.length > 0 && (
              <p className="text-xs text-stone-500">250g → ₹250 · 500g → ₹480 · 1kg → ₹920 (example)</p>
            )}
          </div>

          </div>
          <div className="flex gap-2 border-t border-brand-100 px-5 py-3">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-70"
            >
              {isSaving ? 'Saving...' : isEditing ? 'Update Product' : 'Create Product'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-800"
            >
              Cancel
            </button>
          </div>
        </form>
        </div>
        ) : null}
      </div>
    </section>
  );
}

export default AdminProductsPage;
