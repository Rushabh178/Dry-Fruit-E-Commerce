import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import {
  createAdminAccount,
  deleteCustomerAccount,
  listAllUsers,
  removeAdminAccount,
  setUserActiveStatus,
  updateUserAccount
} from '../services/admin/adminUsersApi.js';
import { listGroups } from '../services/access/accessApi.js';
import { useLiveVersion } from '../components/live/Live.jsx';
import usePermissions from '../hooks/usePermissions.js';
import { ADMIN_TOKEN_KEY, decodeJwtPayload, getAdminRole } from '../services/admin/adminSession.js';
import PasswordInput from '../components/ui/PasswordInput';

const EMPTY_FORM = { name: '', email: '', password: '', groupId: '' };

const ROLE_BADGES = {
  superadmin: 'bg-purple-100 text-purple-700',
  admin: 'bg-amber-100 text-amber-700',
  inventory_manager: 'bg-sky-100 text-sky-700',
  staff: 'bg-sky-100 text-sky-700',
  delivery: 'bg-emerald-100 text-emerald-700'
};

function AdminUsersPage({ initialTab = 'user' }) {
  // The navigation bar picks the list (Users or Staff) — there is no second switcher inside the page.
  const tab = initialTab === 'admin' ? 'admin' : 'user';
  const { can, loading: permLoading } = usePermissions();
  const isSuper = getAdminRole() === 'superadmin';
  const myId = String(decodeJwtPayload(localStorage.getItem(ADMIN_TOKEN_KEY))?.userId || '');
  const canView = can(tab === 'admin' ? 'staff.view' : 'users.view');
  const canManage = can(tab === 'admin' ? 'staff.manage' : 'users.manage');
  // Only the super admin may touch admins; nobody touches the super admin; nobody suspends or removes themselves.
  const canActOn = (user) =>
    canManage && user.role !== 'superadmin' && (user.role !== 'admin' || isSuper);
  const isSelf = (user) => String(user._id || user.id) === myId;
  const [data, setData] = useState({ users: [], total: 0, page: 1, pages: 1 });
  const [isLoading, setIsLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_FORM);
  const [createSaving, setCreateSaving] = useState(false);
  const dialogRef = useRef(null);
  const [groups, setGroups] = useState([]);
  const [editUser, setEditUser] = useState(null); // { id, name, email, role, groupId, password }
  const [editSaving, setEditSaving] = useState(false);

  const openEdit = (user) => {
    const id = String(user._id || user.id);
    setEditUser({ id, name: user.name || '', email: user.email || '', role: user.role, groupId: user.groupId || '', password: '' });
    if (!groups.length) listGroups().then((g) => setGroups(g || [])).catch(() => setGroups([]));
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    const isGrouped = ['staff', 'inventory_manager', 'delivery'].includes(editUser.role);
    if (isGrouped && !editUser.groupId) {
      toast.error('Pick a permission group.');
      return;
    }
    setEditSaving(true);
    try {
      const payload = { name: editUser.name, email: editUser.email };
      if (isGrouped) payload.groupId = editUser.groupId;
      if (editUser.password) payload.password = editUser.password;
      await updateUserAccount(editUser.id, payload);
      toast.success('User updated.');
      setEditUser(null);
      loadUsers(tab);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update user.');
    } finally {
      setEditSaving(false);
    }
  };

  useEffect(() => {
    if (showCreate) listGroups().then((g) => setGroups(g || [])).catch(() => setGroups([]));
  }, [showCreate]);

  const liveVersion = useLiveVersion();
  const loadUsers = (role) => {
    listAllUsers({ role, limit: 100 })
      .then((result) => setData(result))
      .catch(() => toast.error('Could not load users.'))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    if (permLoading || !canView) return;
    setIsLoading(true);
    loadUsers(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, permLoading, canView]);

  useEffect(() => {
    if (liveVersion > 0 && canView) loadUsers(tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveVersion]);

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
    if (!createForm.groupId) {
      toast.error('Pick a permission group for this staff member.');
      return;
    }
    setCreateSaving(true);
    try {
      await createAdminAccount(createForm);
      toast.success('Staff account created.');
      setShowCreate(false);
      setCreateForm(EMPTY_FORM);
      loadUsers('admin');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not create staff account.');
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
        <h2 className="text-3xl font-semibold text-brand-900">{tab === 'admin' ? 'Staff Management' : 'User Management'}</h2>
        <p className="text-sm text-stone-500">{data.total} total records</p>
      </motion.div>

      {tab === 'admin' && canManage && (
        <motion.div variants={fadeUp} className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
          >
            + Create Staff Account
          </button>
        </motion.div>
      )}
      {!permLoading && !canView && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          Your group does not have access to this list.
        </p>
      )}
      {!permLoading && canView && !canManage && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
          👁 View only — your group cannot change these accounts.
        </p>
      )}

      {/* Table */}
      <motion.div
        variants={fadeUp}
        className="overflow-hidden rounded-[24px] border border-white/80 bg-white/90 shadow-premium"
      >
        {permLoading || isLoading ? (
          <div className="divide-y divide-brand-100">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton-shimmer mx-4 my-3 h-10 rounded-2xl" />
            ))}
          </div>
        ) : !canView ? null : data.users.length === 0 ? (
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
                        ROLE_BADGES[user.role] || 'bg-stone-100 text-stone-600'
                      }`}>{String(user.role).replace('_', ' ')}</span>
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
                        {canActOn(user) && (
                          <button
                            type="button"
                            onClick={() => openEdit(user)}
                            className="rounded-full border border-brand-200 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                          >
                            Edit
                          </button>
                        )}
                        {/* Suspend / Reactivate (not for superadmin) */}
                        {canActOn(user) && !isSelf(user) && (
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
                        {tab === 'user' && canActOn(user) && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomer(String(user._id))}
                            className="rounded-full border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Delete
                          </button>
                        )}
                        {tab === 'admin' && canActOn(user) && !isSelf(user) && (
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

      {/* Edit user modal */}
      {editUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setEditUser(null); }}
        >
          <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-premium">
            <h3 className="mb-4 text-xl font-semibold text-brand-900">Edit user</h3>
            <form onSubmit={handleEditSave} className="space-y-3">
              {[
                { field: 'name', label: 'Full Name', type: 'text' },
                { field: 'email', label: 'Email', type: 'email' }
              ].map(({ field, label, type }) => (
                <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
                  <span>{label}</span>
                  <input
                    type={type}
                    required
                    value={editUser[field]}
                    onChange={(e) => setEditUser((u) => ({ ...u, [field]: e.target.value }))}
                    className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                  />
                </label>
              ))}
              {['staff', 'inventory_manager', 'delivery'].includes(editUser.role) ? (
                <label className="block space-y-1 text-sm font-medium text-stone-700">
                  <span>Permission group</span>
                  <select
                    required
                    value={editUser.groupId}
                    onChange={(e) => setEditUser((u) => ({ ...u, groupId: e.target.value }))}
                    className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                  >
                    <option value="">Select a group…</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              <label className="block space-y-1 text-sm font-medium text-stone-700">
                <span>New password <span className="font-normal text-stone-400">(leave blank to keep the current one)</span></span>
                <PasswordInput
                  minLength={8}
                  autoComplete="new-password"
                  value={editUser.password}
                  onChange={(e) => setEditUser((u) => ({ ...u, password: e.target.value }))}
                  className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                />
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setEditUser(null)} className="rounded-full border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-50">
                  Cancel
                </button>
                <button type="submit" disabled={editSaving} className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                  {editSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
            <h3 className="mb-4 text-xl font-semibold text-brand-900">Create Staff Account</h3>
            <form onSubmit={handleCreateAdmin} className="space-y-3">
              {[
                { field: 'name', label: 'Full Name', type: 'text' },
                { field: 'email', label: 'Email', type: 'email' },
                { field: 'password', label: 'Password', type: 'password' }
              ].map(({ field, label, type }) => (
                <label key={field} className="block space-y-1 text-sm font-medium text-stone-700">
                  <span>{label}</span>
                  {type === 'password' ? (
                    <PasswordInput
                      required
                      value={createForm[field]}
                      onChange={(e) => setCreateForm((f) => ({ ...f, [field]: e.target.value }))}
                      className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                    />
                  ) : (
                    <input
                      type={type}
                      required
                      value={createForm[field]}
                      onChange={(e) => setCreateForm((f) => ({ ...f, [field]: e.target.value }))}
                      className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                    />
                  )}
                </label>
              ))}
              {(
                <label className="block space-y-1 text-sm font-medium text-stone-700">
                  <span>Permission group</span>
                  <select
                    required
                    value={createForm.groupId}
                    onChange={(e) => setCreateForm((f) => ({ ...f, groupId: e.target.value }))}
                    className="h-10 w-full rounded-2xl border border-brand-200 bg-brand-50/70 px-3 text-sm text-brand-900 outline-none"
                  >
                    <option value="">Select a group…</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                  <span className="block text-xs font-normal text-stone-500">
                    The group decides what this person can see and do. Manage groups under Access Control.
                  </span>
                </label>
              )}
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
                  {createSaving ? 'Creating…' : 'Create Account'}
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
