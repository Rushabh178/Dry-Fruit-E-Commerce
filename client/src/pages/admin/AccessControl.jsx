import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import useLive from '../../hooks/useLive.js';
import usePermissions from '../../hooks/usePermissions.js';
import {
  assignStaffGroup,
  createGroup,
  deleteGroup,
  getFixedAccess,
  getPermissionCatalog,
  listGroups,
  listStaffAccess,
  updateGroup
} from '../../services/access/accessApi.js';

const ROLE_LABEL = {
  admin: 'Admin',
  staff: 'Staff',
  inventory_manager: 'Inventory Manager',
  delivery: 'Delivery',
  superadmin: 'Super admin'
};

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

function GroupEditor({ catalog, group, isNew, onSaved, onDeleted, readOnly = false }) {
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description || '');
  const [selected, setSelected] = useState(new Set(group.permissions));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(group.name);
    setDescription(group.description || '');
    setSelected(new Set(group.permissions));
  }, [group]);

  const toggle = (key) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const toggleSection = (section) =>
    setSelected((cur) => {
      const next = new Set(cur);
      const keys = section.permissions.map((p) => p.key);
      const all = keys.every((k) => next.has(k));
      keys.forEach((k) => (all ? next.delete(k) : next.add(k)));
      return next;
    });

  const save = async () => {
    if (!name.trim()) {
      toast.error('Give the group a name.');
      return;
    }
    setSaving(true);
    try {
      const payload = { name: name.trim(), description, permissions: [...selected] };
      const saved = isNew ? await createGroup(payload) : await updateGroup(group.id, payload);
      toast.success(isNew ? 'Group created.' : 'Group saved — members are updated instantly.');
      onSaved(saved);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save group.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the group "${group.name}"?`)) return;
    try {
      await deleteGroup(group.id);
      toast.success('Group deleted.');
      onDeleted();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete group.'));
    }
  };

  return (
    <div className="space-y-5 rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium text-stone-700">
          <span>Group name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={readOnly}
            className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm outline-none focus:border-brand-500"
          />
        </label>
        <label className="space-y-1 text-sm font-medium text-stone-700">
          <span>Description</span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={readOnly}
            className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/50 px-3 text-sm outline-none focus:border-brand-500"
          />
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {catalog.map((section) => {
          const keys = section.permissions.map((p) => p.key);
          const count = keys.filter((k) => selected.has(k)).length;
          return (
            <fieldset key={section.key} className="rounded-2xl border border-brand-100 bg-white p-4">
              <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                  <legend className="p-0 text-sm font-semibold text-brand-900">{section.label}</legend>
                  <p className="text-xs text-stone-500">{section.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSection(section)}
                  disabled={readOnly}
                  className="shrink-0 rounded-full border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50"
                >
                  {count === keys.length ? 'Clear' : 'All'} ({count}/{keys.length})
                </button>
              </div>
              <div className="space-y-1.5">
                {section.permissions.map((perm) => (
                  <label key={perm.key} className="flex cursor-pointer items-start gap-2 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      checked={selected.has(perm.key)}
                      onChange={() => toggle(perm.key)}
                      disabled={readOnly}
                      className="mt-0.5 h-4 w-4 accent-brand-700"
                    />
                    <span>{perm.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-stone-500">
          {readOnly
            ? 'View only — you need the "Create / edit / delete groups" permission to change this.'
            : 'Tip: a "View" permission shows the page; without any write permission the page is read-only.'}
        </p>
        <div className={`flex gap-2 ${readOnly ? 'hidden' : ''}`}>
          {!isNew && !group.isSystem ? (
            <button type="button" onClick={remove} className="rounded-full border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50">
              Delete
            </button>
          ) : null}
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="rounded-full bg-brand-800 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-60"
          >
            {saving ? 'Saving…' : isNew ? 'Create group' : 'Save changes'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Tick({ on }) {
  return on ? (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700" title="Allowed">✓</span>
  ) : (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-stone-100 text-xs text-stone-400" title="Not allowed">–</span>
  );
}

/** Read-only grid: every permission (rows) against every group (columns). */
function PermissionMatrix({ catalog, groups, fixed, onOpenGroup }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-stone-600">
        Every permission in the system and who has it. A tick means the group may do it. The Super admin is the owner: absolute
        authority, never part of a group. Admins also always have everything. Click a group name to edit it.
      </p>
      <div className="overflow-x-auto rounded-[24px] border border-white/80 bg-white/90 shadow-premium">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 bg-brand-50 text-xs uppercase tracking-wider text-brand-700">
            <tr>
              <th className="px-4 py-3">Permission</th>
              <th className="px-3 py-3 text-center">Super admin<span className="block text-[10px] font-normal normal-case text-stone-500">owner · no group</span></th>
              <th className="px-3 py-3 text-center">Admin</th>
              {groups.map((g) => (
                <th key={g.id} className="px-3 py-3 text-center">
                  <button type="button" onClick={() => onOpenGroup(g.id)} className="font-semibold uppercase tracking-wider text-brand-800 underline-offset-2 hover:underline">
                    {g.name}
                  </button>
                  <span className="block text-[10px] font-normal normal-case text-stone-500">
                    {g.memberCount} member{g.memberCount === 1 ? '' : 's'}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {catalog.map((section) => (
              <Fragment key={section.key}>
                <tr className="bg-brand-50/60">
                  <td colSpan={3 + groups.length} className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-brand-700">
                    {section.label} <span className="font-normal normal-case text-stone-500">· {section.description}</span>
                  </td>
                </tr>
                {section.permissions.map((perm) => (
                  <tr key={perm.key} className="border-t border-brand-50">
                    <td className="px-4 py-2.5">
                      <p className="text-stone-800">{perm.label}</p>
                      <p className="font-mono text-[10px] text-stone-400">{perm.key}</p>
                    </td>
                    <td className="px-3 py-2.5 text-center"><Tick on /></td>
                    <td className="px-3 py-2.5 text-center"><Tick on /></td>
                    {groups.map((g) => (
                      <td key={g.id} className="px-3 py-2.5 text-center"><Tick on={g.permissions.includes(perm.key)} /></td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <h3 className="text-lg font-semibold text-brand-900">Fixed access (cannot be given to a group)</h3>
        <p className="mb-3 text-xs text-stone-500">These stay with the owner roles for safety.</p>
        <ul className="divide-y divide-brand-50 text-sm">
          {fixed.map((row) => (
            <li key={row.label} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="text-stone-800">{row.label}</span>
              <span className="flex gap-1.5">
                {row.roles.map((r) => (
                  <span key={r} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">{ROLE_LABEL[r] || r}</span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function AccessControlPage() {
  const [tab, setTab] = useState('groups');
  const [catalog, setCatalog] = useState([]);
  const [groups, setGroups] = useState([]);
  const [staff, setStaff] = useState([]);
  const [fixed, setFixed] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const { can, unrestricted, loading: permLoading } = usePermissions();
  const canManage = can('access.manage');

  const load = useCallback(async () => {
    try {
      const [cat, grp, stf, fx] = await Promise.all([getPermissionCatalog(), listGroups(), listStaffAccess(), getFixedAccess()]);
      setFixed(fx || []);
      setCatalog(cat || []);
      setGroups(grp || []);
      setStaff(stf || []);
      setActiveId((cur) => cur || grp?.[0]?.id || '');
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load access settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useLive(['access'], load);

  const active = useMemo(() => groups.find((g) => g.id === activeId) || null, [groups, activeId]);

  const changeGroup = async (user, groupId) => {
    if (!canManage) return;
    try {
      await assignStaffGroup(user.id, groupId);
      toast.success(`${user.name} updated.`);
      load();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not change group.'));
    }
  };

  if (loading || permLoading) return <div className="h-40 animate-pulse rounded-[24px] bg-white/70" />;

  const groupedStaff = staff.filter((u) => ['staff', 'inventory_manager', 'delivery'].includes(u.role));
  const otherStaff = staff.filter((u) => !['staff', 'inventory_manager', 'delivery'].includes(u.role));

  return (
    <section className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{unrestricted ? 'Admin only' : canManage ? 'Delegated access' : 'View only'}</p>
        <h2 className="text-3xl font-semibold text-brand-900">Access Control</h2>
        <p className="mt-1 max-w-2xl text-sm text-stone-600">
          Create groups, choose exactly which pages and actions each group has, then put staff into a group.
          Admins and the super admin are never restricted. Changes apply instantly — staff don't need to log in again.
        </p>
      </div>

      <div className="flex gap-2">
        {[['groups', 'Groups & permissions'], ['matrix', 'Permission matrix'], ['staff', `Staff (${staff.length})`]].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              tab === key ? 'bg-brand-800 text-white' : 'border border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'matrix' ? (
        <PermissionMatrix
          catalog={catalog}
          groups={groups}
          fixed={fixed}
          onOpenGroup={(id) => {
            setCreating(false);
            setActiveId(id);
            setTab('groups');
          }}
        />
      ) : tab === 'groups' ? (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-2">
            {groups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setCreating(false);
                  setActiveId(g.id);
                }}
                className={`w-full rounded-2xl border p-3 text-left transition ${
                  !creating && activeId === g.id ? 'border-brand-400 bg-brand-50' : 'border-brand-100 bg-white hover:bg-brand-50/50'
                }`}
              >
                <p className="text-sm font-semibold text-brand-900">
                  {g.name} {g.isSystem ? <span className="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] text-sky-700">built-in</span> : null}
                </p>
                <p className="text-xs text-stone-500">
                  {g.permissions.length} permissions · {g.memberCount} member{g.memberCount === 1 ? '' : 's'}
                </p>
              </button>
            ))}
            {canManage ? <button
              type="button"
              onClick={() => setCreating(true)}
              className={`w-full rounded-2xl border border-dashed px-3 py-3 text-sm font-semibold ${
                creating ? 'border-brand-500 bg-brand-50 text-brand-900' : 'border-brand-300 text-brand-700 hover:bg-brand-50'
              }`}
            >
              + New group
            </button> : null}
          </aside>

          <div>
            {creating ? (
              <GroupEditor
                key="new"
                catalog={catalog}
                isNew
                group={{ name: '', description: '', permissions: [] }}
                onSaved={(saved) => {
                  setCreating(false);
                  setActiveId(saved.id);
                  load();
                }}
                onDeleted={() => {}}
              />
            ) : active ? (
              <GroupEditor
                key={active.id}
                catalog={catalog}
                group={active}
                onSaved={load}
                readOnly={!canManage}
                onDeleted={() => {
                  setActiveId('');
                  load();
                }}
              />
            ) : (
              <p className="rounded-2xl bg-white/80 p-8 text-center text-sm text-stone-500">Select or create a group.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-[24px] border border-white/80 bg-white/90 shadow-premium">
            <table className="w-full text-left text-sm">
              <thead className="bg-brand-50/70 text-xs uppercase tracking-wider text-brand-700">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Permission group</th>
                </tr>
              </thead>
              <tbody>
                {groupedStaff.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-stone-500">
                      No group-based staff yet. Create one from Staff → "+ Create Staff Account" → role "Staff".
                    </td>
                  </tr>
                ) : (
                  groupedStaff.map((u) => (
                    <tr key={u.id} className="border-t border-brand-100">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-brand-900">{u.name}</p>
                        <p className="text-xs text-stone-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">{ROLE_LABEL[u.role] || u.role}</td>
                      <td className="px-4 py-3">
                        <select
                          value={u.groupId || groups.find((g) => g.name === u.groupName)?.id || ''}
                          onChange={(e) => changeGroup(u, e.target.value)}
                          disabled={!canManage}
                          className="h-10 rounded-xl border border-brand-200 bg-white px-2 text-sm"
                        >
                          <option value="">— no access —</option>
                          {groups.map((g) => (
                            <option key={g.id} value={g.id}>{g.name}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {otherStaff.length ? (
            <p className="text-xs text-stone-500">
              Not group-controlled: {otherStaff.map((u) => `${u.name} (${ROLE_LABEL[u.role] || u.role}${u.role === 'admin' ? ', full access' : ''})`).join(', ')}.
            </p>
          ) : null}
        </div>
      )}
    </section>
  );
}
