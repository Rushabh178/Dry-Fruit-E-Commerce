import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import {
  createAdminAccount,
  deleteCustomerAccount,
  listAllUsers,
  removeAdminAccount,
  setUserActiveStatus
} from '../services/admin/adminUsersApi.js';

const TABS = [
  { value: 'user', label: 'Customers' },
  { value: 'admin', label: 'Admins' }
];

const EMPTY_FORM = { name: '', email: '', password: '' };

function AdminUsersPage({ initialTab = 'user' }) {
  const [tab, setTab] = useState(initialTab === 'admin' ? 'admin' : 'user');
  const [data, setData] = useState({ users: [], total: 0, page: 1, pages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_FORM);
  const [createSaving, setCreateSaving] = useState(false);
  const dialogRef = useRef(null);

  const loadUsers = (role) => {
    setIsLoading(true);
    listAllUsers({ role, limit: 100 })
      .then((result) => setData(result))
      .catch(() => toast.error('Could not load users.'))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    setTab(initialTab === 'admin' ? 'admin' : 'user');
  }, [initialTab]);

  useEffect(() => {
    loadUsers(tab);
  }, [tab]);

  const handleSuspend = async (userId, current) => {
    try {
      await setUserActiveStatus(userId, !current);
      setData((d) => ({
        ...d,
        users: d.users.map((u) =>
          String(u._id) === String(userId) ? { ...u, isActive: !current } : u
        )
      }));
      toast.success(current ? 'User suspended.' : 'User reactivated.');
    } catch {
      toast.error('Could not update user status.');
    }
  };

  const handleDeleteCustomer = async (userId) => {
    try {
      await deleteCustomerAccount(userId);
      setData((d) => ({ ...d, users: d.users.filter((u) => String(u._id) !== String(userId)) }));
      toast.success('Customer deleted.');
    } catch {
      toast.error('Could not delete customer.');
    }
  };

  const handleDeleteAdmin = async (userId) => {
    try {
      await removeAdminAccount(userId);
      setData((d) => ({ ...d, users: d.users.filter((u) => String(u._id) !== String(userId)) }));
      toast.success('Admin removed.');
    } catch {
      toast.error('Could not remove admin.');
    }
  };

  const handleCreateAdmin = async (e) => {
    e.preventDefault();
    if (!createForm.name || !createForm.email || !createForm.password) {
      toast.error('All fields are required.');
      return;
    }
    setCreateSaving(true);
    try {
      await createAdminAccount(createForm);
      toast.success('Admin account created.');
      setShowCreate(false);
      setCreateForm(EMPTY_FORM);
      loadUsers('admin');
      if (tab !== 'admin') setTab('admin');
    } catch {
      toast.error('Could not create admin.');
    } finally {
      setCreateSaving(false);
    }
  };

  return (
    <motion.div
      className="space-y-5 pb-20"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl font-semibold text-brand-900">User Management</h2>
        <p className="text-sm text-stone-500">{data.total} total records</p>
      </motion.div>

      {/* Tabs + Create button */}
      <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-full border border-brand-100 bg-brand-50/80 p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                tab === t.value
                  ? 'bg-brand-800 text-white'
                  : 'text-stone-600 hover:bg-brand-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'admin' && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
          >
            + Create Admin
          </button>
        )}
      </motion.div>

      {/* Table */}
      <motion.div
        variants={fadeUp}
        className="overflow-hidden rounded-[24px] border border-white/80 bg-white/90 shadow-premium"
      >
        {isLoading ? (
          <div className="divide-y divide-brand-100">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer mx-4 my-3 h-10 rounded-2xl" />
            ))}
          </div>
        ) : data.users.length === 0 ? (
          <p className="p-6 text-center text-stone-500">No users found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-brand-100 bg-brand-50/80">
                  {['Name', 'Email', 'Role', 'Status', 'Joined', 'Actions'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-stone-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-50">
                {data.users.map((user) => (
                  <tr key={String(user._id)} className="hover:bg-brand-50/40">
                    <td className="px-4 py-3 font-medium text-brand-900">{user.name || '—'}</td>
                    <td className="px-4 py-3 text-stone-600">{user.email}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        user.role === 'superadmin'
                          ? 'bg-purple-100 text-purple-700'
                          : user.role === 'admin'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-stone-100 text-stone-600'
                      }`}>{user.role}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                        user.isActive !== false
                          ? 'bg-green-100 text-green-700'
                          : 'bg-rose-100 text-rose-600'
                      }`}>
                        {user.isActive !== false ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-500">
                      {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {/* Suspend / Reactivate (not for superadmin) */}
                        {user.role !== 'superadmin' && (
                          <button
                            type="button"
                            onClick={() => handleSuspend(String(user._id), user.isActive !== false)}
                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                              user.isActive !== false
                                ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                : 'border-green-200 text-green-700 hover:bg-green-50'
                            }`}
                          >
                            {user.isActive !== false ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                        {/* Delete */}
                        {tab === 'user' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(String(user._id))}
                            className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Delete
                          </button>
                        )}
                        {tab === 'admin' && user.role !== 'superadmin' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAdmin(String(user._id))}
                            className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Create Admin Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) { setShowCreate(false); setCreateForm(EMPTY_FORM); } }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-premium"
            ref={dialogRef}
          >
            <h3 className="mb-4 text-xl font-semibold text-brand-900">Create Admin Account</h3>
            <form onSubmit={handleCreateAdmin} className="space-y-3">
              {[
                { field: 'name', label: 'Full Name', type: 'text' },
                { field: 'email', label: 'Email', type: 'email' },
                { field: 'password', label: 'Password', type: 'password' }
              ].map(({ field, label, type }) => (
                <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
                  <span>{label}</span>
                  <input
                    type={type}
                    required
                    value={createForm[field]}
                    onChange={(e) => setCreateForm((f) => ({ ...f, [field]: e.target.value }))}
                    className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                  />
                </label>
              ))}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowCreate(false); setCreateForm(EMPTY_FORM); }}
                  className="rounded-full border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSaving}
                  className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {createSaving ? 'Creating…' : 'Create Admin'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}

export default AdminUsersPage;
