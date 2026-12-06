import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useLiveVersion } from '../../components/live/Live.jsx';
import {
  createCoupon,
  deleteCoupon,
  getAdminCoupons,
  updateCoupon
} from '../../services/coupons/couponApi.js';

const EMPTY_FORM = {
  code: '',
  discountType: 'percentage',
  value: '',
  minOrderValue: '0',
  usageMode: 'per_user', // 'per_user' = festival offer, 'limited' = first N customers
  perUserLimit: '1',
  usageLimit: '',
  expiryDate: ''
};

function toDateInputValue(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function isDepleted(coupon) {
  if (coupon.usageLimit === null || coupon.usageLimit === undefined) return false;
  return (coupon.usedBy?.length ?? coupon.usedCount ?? 0) >= coupon.usageLimit;
}

const USAGE_MODES = [
  {
    value: 'per_user',
    title: 'Festival / everyone',
    text: 'Every customer can use it (set how many times each) until the expiry date.'
  },
  {
    value: 'limited',
    title: 'Limited — first N customers',
    text: 'Stops as soon as the total number of uses is reached, even before expiry.'
  }
];

function CouponStatusBadge({ coupon }) {
  const now = Date.now();
  const expired = new Date(coupon.expiryDate).getTime() <= now;
  const depleted = isDepleted(coupon);

  if (expired) {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
        Expired
      </span>
    );
  }
  if (depleted) {
    return (
      <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-700">
        Depleted
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-700">
      Active
    </span>
  );
}

function FormField({ label, error, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold uppercase tracking-wide text-brand-700">{label}</label>
      {children}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

function validate(form) {
  const errors = {};
  if (!form.code.trim()) errors.code = 'Code is required.';
  if (!form.value || Number(form.value) <= 0) errors.value = 'Must be greater than 0.';
  if (form.discountType === 'percentage' && Number(form.value) > 100)
    errors.value = 'Percentage cannot exceed 100.';
  if (!form.perUserLimit || Number(form.perUserLimit) < 1) errors.perUserLimit = 'Must be at least 1.';
  if (form.usageMode === 'limited') {
    if (!form.usageLimit || Number(form.usageLimit) < 1) errors.usageLimit = 'Enter how many uses are available.';
    else if (Number(form.perUserLimit) > Number(form.usageLimit)) errors.perUserLimit = 'Cannot exceed the total uses.';
  }
  if (!form.expiryDate) errors.expiryDate = 'Expiry date is required.';
  return errors;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [deleteConfirmId, setDeleteConfirmId] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const isEditing = Boolean(editingId);

  function loadCoupons() {
    getAdminCoupons()
      .then((data) => setCoupons(Array.isArray(data) ? data : []))
      .catch(() => {
        toast.error('Failed to load coupons.');
        setCoupons([]);
      })
      .finally(() => setIsLoading(false));
  }

  const liveVersion = useLiveVersion();
  useEffect(() => {
    loadCoupons();
  }, [liveVersion]);

  const filtered = useMemo(() => {
    const now = Date.now();
    return coupons.filter((c) => {
      const expired = new Date(c.expiryDate).getTime() <= now;
      const depleted = isDepleted(c);
      const matchStatus =
        filterStatus === 'all' ||
        (filterStatus === 'active' && !expired && !depleted) ||
        (filterStatus === 'expired' && expired) ||
        (filterStatus === 'depleted' && !expired && depleted);
      const matchSearch = !searchQuery || c.code.toLowerCase().includes(searchQuery.toLowerCase());
      return matchStatus && matchSearch;
    });
  }, [coupons, filterStatus, searchQuery]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setEditingId('');
    setShowModal(true);
  }

  function openEdit(coupon) {
    setForm({
      code: coupon.code,
      discountType: coupon.discountType,
      value: String(coupon.value),
      minOrderValue: String(coupon.minOrderValue ?? 0),
      usageMode: coupon.usageMode || 'limited',
      perUserLimit: String(coupon.perUserLimit ?? 1),
      usageLimit: coupon.usageLimit ? String(coupon.usageLimit) : '',
      expiryDate: toDateInputValue(coupon.expiryDate)
    });
    setFormErrors({});
    setEditingId(coupon._id);
    setShowModal(true);
  }

  function closeModal() {
    if (isSaving) return;
    setShowModal(false);
    setEditingId('');
    setForm(EMPTY_FORM);
    setFormErrors({});
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => ({ ...prev, [name]: '' }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate(form);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    const payload = {
      code: form.code.trim().toUpperCase(),
      discountType: form.discountType,
      value: Number(form.value),
      minOrderValue: Number(form.minOrderValue) || 0,
      usageMode: form.usageMode,
      perUserLimit: Number(form.perUserLimit) || 1,
      usageLimit: form.usageMode === 'limited' ? Number(form.usageLimit) : null,
      expiryDate: new Date(form.expiryDate).toISOString()
    };

    setIsSaving(true);
    try {
      if (isEditing) {
        const updated = await updateCoupon(editingId, payload);
        setCoupons((prev) => prev.map((c) => (c._id === editingId ? { ...c, ...updated } : c)));
        toast.success('Coupon updated.');
      } else {
        const created = await createCoupon(payload);
        setCoupons((prev) => [created, ...prev]);
        toast.success('Coupon created.');
      }
      closeModal();
    } catch (error) {
      const msg = error?.response?.data?.message || error?.message || 'Failed to save coupon.';
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(couponId) {
    try {
      await deleteCoupon(couponId);
      setCoupons((prev) => prev.filter((c) => c._id !== couponId));
      toast.success('Coupon deleted.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to delete coupon.');
    } finally {
      setDeleteConfirmId('');
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-900">Coupons</h1>
          <p className="mt-0.5 text-sm text-brand-600">
            {coupons.length} coupon{coupons.length !== 1 ? 's' : ''} total
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-brand-900 active:scale-95"
        >
          <span aria-hidden="true">+</span> New Coupon
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          placeholder="Search by code…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-9 rounded-full border border-brand-200 bg-white px-4 text-sm text-brand-900 placeholder:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400"
        />
        {['all', 'active', 'expired', 'depleted'].map((s) => (
          <button
            key={s}
            type="button"
            data-ro-ok
            onClick={() => setFilterStatus(s)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${
              filterStatus === s
                ? 'bg-brand-800 text-white shadow'
                : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-brand-200/70 bg-white shadow-sm">
        {isLoading ? (
          <div className="space-y-px p-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-brand-100/60" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-brand-500">
            {coupons.length === 0 ? 'No coupons yet. Create your first one.' : 'No coupons match the current filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-brand-100 bg-brand-50/60 text-left text-xs font-semibold uppercase tracking-wide text-brand-600">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Value</th>
                  <th className="px-4 py-3">Min Order</th>
                  <th className="px-4 py-3">Usage</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100">
                {filtered.map((coupon) => {
                  const usedCount = coupon.usedBy?.length ?? coupon.usedCount ?? 0;
                  return (
                    <tr key={coupon._id} className="transition hover:bg-brand-50/40">
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-brand-100 px-2 py-1 font-mono text-xs font-bold tracking-wider text-brand-800">
                          {coupon.code}
                        </span>
                      </td>
                      <td className="px-4 py-3 capitalize text-brand-700">{coupon.discountType}</td>
                      <td className="px-4 py-3 font-semibold text-brand-900">
                        {coupon.discountType === 'percentage' ? `${coupon.value}%` : `₹${coupon.value}`}
                      </td>
                      <td className="px-4 py-3 text-brand-700">
                        {coupon.minOrderValue > 0 ? `₹${coupon.minOrderValue}` : '—'}
                      </td>
                      <td className="px-4 py-3">
                        {coupon.usageLimit ? (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-brand-100">
                              <div
                                className="h-full rounded-full bg-brand-600 transition-all"
                                style={{ width: `${Math.min(100, (usedCount / coupon.usageLimit) * 100)}%` }}
                              />
                            </div>
                            <span className="text-xs text-brand-600">
                              {usedCount}/{coupon.usageLimit} used
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-brand-600">{usedCount} used · no total cap</span>
                        )}
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          {coupon.perUserLimit || 1}× per customer
                          {coupon.usageLimit
                            ? ` · ${Math.max(0, coupon.usageLimit - usedCount)} left`
                            : ' · until expiry'}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-brand-700">{formatDate(coupon.expiryDate)}</td>
                      <td className="px-4 py-3">
                        <CouponStatusBadge coupon={coupon} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(coupon)}
                            className="rounded-lg px-3 py-1.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-100"
                          >
                            Edit
                          </button>
                          {deleteConfirmId === coupon._id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(coupon._id)}
                                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmId('')}
                                className="rounded-lg px-2 py-1.5 text-xs font-semibold text-brand-600 hover:bg-brand-100"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(coupon._id)}
                              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && closeModal()}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4">
              <h2 className="text-lg font-semibold text-brand-900">
                {isEditing ? 'Edit Coupon' : 'Create Coupon'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={isSaving}
                className="flex h-8 w-8 items-center justify-center rounded-full text-brand-500 hover:bg-brand-100"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-6">
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Coupon Code" error={formErrors.code}>
                  <input
                    name="code"
                    value={form.code}
                    onChange={handleChange}
                    placeholder="e.g. SAVE20"
                    className="h-10 rounded-xl border border-brand-200 px-3 font-mono text-sm uppercase tracking-wider text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </FormField>

                <FormField label="Discount Type">
                  <select
                    name="discountType"
                    value={form.discountType}
                    onChange={handleChange}
                    className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (₹)</option>
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  label={form.discountType === 'percentage' ? 'Discount (%)' : 'Discount (₹)'}
                  error={formErrors.value}
                >
                  <input
                    name="value"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={form.discountType === 'percentage' ? '100' : undefined}
                    value={form.value}
                    onChange={handleChange}
                    placeholder={form.discountType === 'percentage' ? '0–100' : '0.00'}
                    className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </FormField>

                <FormField label="Min Order Value (₹)">
                  <input
                    name="minOrderValue"
                    type="number"
                    min="0"
                    step="1"
                    value={form.minOrderValue}
                    onChange={handleChange}
                    placeholder="0"
                    className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </FormField>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Usage type</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {USAGE_MODES.map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, usageMode: mode.value }))}
                      className={`rounded-xl border p-3 text-left transition ${
                        form.usageMode === mode.value
                          ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-300'
                          : 'border-brand-200 bg-white hover:bg-brand-50/50'
                      }`}
                    >
                      <span className="block text-sm font-semibold text-brand-900">{mode.title}</span>
                      <span className="mt-0.5 block text-xs text-stone-600">{mode.text}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Uses per customer" error={formErrors.perUserLimit}>
                  <input
                    name="perUserLimit"
                    type="number"
                    min="1"
                    step="1"
                    value={form.perUserLimit}
                    onChange={handleChange}
                    placeholder="1"
                    className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </FormField>

                {form.usageMode === 'limited' ? (
                  <FormField label="Total uses available" error={formErrors.usageLimit}>
                    <input
                      name="usageLimit"
                      type="number"
                      min="1"
                      step="1"
                      value={form.usageLimit}
                      onChange={handleChange}
                      placeholder="e.g. 100"
                      className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                    />
                  </FormField>
                ) : (
                  <FormField label="Total uses available">
                    <div className="flex h-10 items-center rounded-xl border border-dashed border-brand-200 bg-brand-50/50 px-3 text-sm text-stone-500">
                      Unlimited until expiry
                    </div>
                  </FormField>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Expiry Date" error={formErrors.expiryDate}>
                  <input
                    name="expiryDate"
                    type="date"
                    value={form.expiryDate}
                    onChange={handleChange}
                    min={new Date().toISOString().slice(0, 10)}
                    className="h-10 rounded-xl border border-brand-200 px-3 text-sm text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </FormField>
              </div>

              {/* Preview */}
              {form.code && form.value && form.expiryDate && (
                <div className="rounded-xl bg-brand-50 p-3 text-xs text-brand-700">
                  <span className="font-semibold">{form.code.toUpperCase()}</span>
                  {' · '}
                  {form.discountType === 'percentage' ? `${form.value}% off` : `₹${form.value} off`}
                  {Number(form.minOrderValue) > 0 && ` · min ₹${form.minOrderValue}`}
                  {' · '}
                  expires {formatDate(form.expiryDate)}
                  {' · '}
                  {form.usageMode === 'limited'
                    ? `first ${form.usageLimit || '?'} uses`
                    : 'open to everyone'}
                  {` · ${form.perUserLimit || 1}× per customer`}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-brand-100 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={isSaving}
                  className="rounded-full border border-brand-200 px-5 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-full bg-brand-800 px-6 py-2 text-sm font-semibold text-white shadow transition hover:bg-brand-900 disabled:opacity-60"
                >
                  {isSaving ? 'Saving…' : isEditing ? 'Update Coupon' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
