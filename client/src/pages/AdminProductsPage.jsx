import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { SkeletonRow } from '../components/loaders/SkeletonCard.jsx';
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
  featured: false
};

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
      })
      .catch(() => {
        if (!mounted) return;
        setProducts([]);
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
  }, []);

  const setField = (field) => (event) => {
    const value = field === 'featured' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setEditingId('');
    setForm(INITIAL_FORM);
    setImageFile(null);
    setImagePreview('');
  };

  const startEdit = (product) => {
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
      featured: Boolean(product.featured)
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
      formData.append('category', form.category.trim());
      formData.append('description', form.description.trim());
      formData.append('rating', String(form.rating).trim());
      formData.append('reviewsCount', String(form.reviewsCount).trim());
      formData.append('featured', String(Boolean(form.featured)));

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
      <h2 className="text-3xl font-semibold text-brand-900">Admin Products</h2>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <article className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
          <h3 className="text-xl font-semibold text-brand-900">Product Catalog</h3>

          {error ? <p className="mt-3 text-sm font-medium text-rose-700">{error}</p> : null}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-brand-700">
                  <th className="pb-2 font-semibold">Image</th>
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 font-semibold">Category</th>
                  <th className="pb-2 font-semibold">Price</th>
                  <th className="pb-2 font-semibold">Stock</th>
                  <th className="pb-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {isLoading
                  ? Array.from({ length: 5 }).map((_, index) => <SkeletonRow key={`product-row-${index}`} cols={6} />)
                  : sortedProducts.map((product) => (
                      <tr key={product._id} className="border-b border-brand-50 last:border-0">
                        <td className="py-3">
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-10 w-10 rounded-xl border border-brand-100 object-cover"
                          />
                        </td>
                        <td className="py-3 font-medium text-brand-900">{product.name}</td>
                        <td className="py-3 text-stone-700">{product.category}</td>
                        <td className="py-3 text-stone-700">{formatCurrency(product.price)}</td>
                        <td className="py-3 text-stone-700">{product.stock}</td>
                        <td className="py-3">
                          <div className="flex items-center gap-2">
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

        <form onSubmit={handleSubmit} className="space-y-3 rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
          <h3 className="text-xl font-semibold text-brand-900">{isEditing ? 'Edit Product' : 'Add Product'}</h3>

          {[
            { field: 'name', label: 'Name' },
            { field: 'category', label: 'Category' },
            { field: 'price', label: 'Price', type: 'number' },
            { field: 'discount', label: 'Offer (%)', type: 'number' },
            { field: 'stock', label: 'Stock', type: 'number' },
            { field: 'rating', label: 'Rating', type: 'number' },
            { field: 'reviewsCount', label: 'Reviews Count', type: 'number' }
          ].map(({ field, label, type = 'text' }) => (
            <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
              <span>{label}</span>
              <input
                type={type}
                value={form[field]}
                onChange={setField(field)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
              />
            </label>
          ))}

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={setField('description')}
              className="w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 py-2 text-sm text-brand-900 outline-none"
            />
          </label>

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

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-70"
            >
              {isSaving ? 'Saving...' : isEditing ? 'Update Product' : 'Create Product'}
            </button>
            {isEditing ? (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-800"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </section>
  );
}

export default AdminProductsPage;
