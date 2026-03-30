import { useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { updateMyProfile } from '../../services/users/userApi.js';

function AccountProfilePage() {
  const { user, updateCurrentUser } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || user?.fullName || '',
    email: user?.email || ''
  });
  const [isSaving, setIsSaving] = useState(false);

  const onChange = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    try {
      const updatedUser = await updateMyProfile(form);
      updateCurrentUser(updatedUser);
      toast.success('Profile updated successfully.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Profile Edit</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-900">Manage Account Details</h2>
      </div>

      <label className="block space-y-1 text-sm font-medium text-stone-700">
        <span>Full Name</span>
        <input
          type="text"
          value={form.name}
          onChange={onChange('name')}
          className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
        />
      </label>

      <label className="block space-y-1 text-sm font-medium text-stone-700">
        <span>Email</span>
        <input
          type="email"
          value={form.email}
          onChange={onChange('email')}
          className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
        />
      </label>

      <button
        type="submit"
        disabled={isSaving}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:opacity-70"
      >
        {isSaving ? 'Saving…' : 'Save Changes'}
      </button>
    </form>
  );
}

export default AccountProfilePage;
