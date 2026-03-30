import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { createAddress, deleteAddress, getAddressBook, updateAddress } from '../../services/address/addressApi.js';

const INITIAL_FORM = {
  fullName: '',
  phone: '',
  pincode: '',
  city: '',
  state: '',
  street: '',
  landmark: '',
  type: 'home',
  isDefault: false
};

function formatAddressType(type) {
  if (type === 'office' || type === 'work') return 'Office';
  if (type === 'other') return 'Other';
  return 'Home';
}

function AccountAddressesPage() {
  const [addresses, setAddresses] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [editingId, setEditingId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    getAddressBook()
      .then((data) => setAddresses(data.addresses || []))
      .catch(() => setAddresses([]))
      .finally(() => setIsLoading(false));
  }, []);

  const setField = (field) => (event) => {
    const value = field === 'isDefault' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setForm(INITIAL_FORM);
    setEditingId('');
  };

  const submit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      const data = editingId ? await updateAddress(editingId, form) : await createAddress(form);
      setAddresses(data.addresses || []);
      resetForm();
      toast.success(editingId ? 'Address updated.' : 'Address added.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to save address.');
    } finally {
      setIsSaving(false);
    }
  };

  const startEdit = (address) => {
    setEditingId(address._id);
    setForm({
      fullName: address.fullName || '',
      phone: address.phone || '',
      pincode: address.pincode || '',
      city: address.city || '',
      state: address.state || '',
      street: address.street || '',
      landmark: address.landmark || '',
      type: address.type || 'home',
      isDefault: Boolean(address.isDefault)
    });
  };

  const remove = async (id) => {
    try {
      const data = await deleteAddress(id);
      setAddresses(data.addresses || []);
      if (editingId === id) {
        resetForm();
      }
      toast.success('Address removed.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to delete address.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Saved Addresses</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-900">Address Book</h2>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-3">
          {isLoading ? (
            <div className="h-24 animate-pulse rounded-[24px] bg-brand-50" />
          ) : addresses.length === 0 ? (
            <div className="rounded-[24px] border border-brand-100 bg-brand-50/70 p-4 text-sm text-stone-600">
              No saved addresses yet.
            </div>
          ) : (
            addresses.map((address) => (
              <article key={address._id} className="rounded-[24px] border border-brand-100 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-brand-900">
                      {address.fullName} · {formatAddressType(address.type)}
                      {address.isDefault ? ' (Default)' : ''}
                    </p>
                    <p className="mt-1 text-sm text-stone-600">
                      {address.street}, {address.landmark ? `${address.landmark}, ` : ''}{address.city}, {address.state} - {address.pincode}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">Phone: {address.phone}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => startEdit(address)} className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
                      Edit
                    </button>
                    <button type="button" onClick={() => remove(address._id)} className="rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700">
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        <form onSubmit={submit} className="space-y-3 rounded-[24px] border border-brand-100 bg-brand-50/50 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-brand-900">{editingId ? 'Edit Address' : 'Add New Address'}</h3>
            {editingId ? null : (
              <span className="rounded-full border border-brand-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-700">
                Home / Office / Other
              </span>
            )}
          </div>
          {['fullName', 'phone', 'pincode', 'city', 'state'].map((field) => (
            <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
              <span>{field.replace(/([A-Z])/g, ' $1').replace(/^./, (s) => s.toUpperCase())}</span>
              <input
                type="text"
                value={form[field]}
                onChange={setField(field)}
                className="h-11 w-full rounded-2xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
              />
            </label>
          ))}

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Street</span>
            <textarea
              rows={3}
              value={form.street}
              onChange={setField('street')}
              className="w-full rounded-2xl border border-brand-200 bg-white px-3 py-2.5 text-sm text-brand-900 outline-none transition focus:border-brand-500"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Landmark</span>
            <input
              type="text"
              value={form.landmark}
              onChange={setField('landmark')}
              className="h-11 w-full rounded-2xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Type</span>
            <select value={form.type} onChange={setField('type')} className="h-11 w-full rounded-2xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500">
              <option value="home">Home</option>
              <option value="office">Office</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="inline-flex items-center gap-2 text-sm font-medium text-stone-700">
            <input type="checkbox" checked={form.isDefault} onChange={setField('isDefault')} className="h-4 w-4 accent-brand-700" />
            Set as default address
          </label>

          <div className="flex gap-2">
            <button type="submit" disabled={isSaving} className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:opacity-70">
              {isSaving ? 'Saving…' : editingId ? 'Update Address' : 'Save Address'}
            </button>
            {editingId ? (
              <button type="button" onClick={resetForm} className="inline-flex min-h-11 items-center justify-center rounded-full border border-brand-200 bg-white px-5 py-2.5 text-sm font-semibold text-brand-800 transition hover:bg-brand-50">
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

export default AccountAddressesPage;
