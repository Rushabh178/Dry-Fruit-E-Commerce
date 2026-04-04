import { useEffect, useState } from 'react';
import { listAdminUsers } from '../../services/admin/adminDashboardApi.js';

function Badge({ label }) {
  const CLS = {
    admin:      'bg-amber-50  border-amber-200  text-amber-700',
    superadmin: 'bg-rose-50   border-rose-200   text-rose-700',
    user:       'bg-brand-50  border-brand-200  text-brand-700',
    Active:     'bg-emerald-50 border-emerald-200 text-emerald-700',
    Inactive:   'bg-stone-100  border-stone-200  text-stone-600',
  };
  const cls = CLS[label] ?? 'bg-stone-50 border-stone-200 text-stone-700';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

function Avatar({ name }) {
  const initials = (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800 ring-2 ring-brand-50">
      {initials}
    </span>
  );
}

function SkeletonRow() {
  return (
    <tr>
      {Array.from({ length: 5 }).map((_, i) => (
        <td key={i} className="py-3 pr-4">
          <div className="h-4 w-full animate-pulse rounded bg-brand-50" />
        </td>
      ))}
    </tr>
  );
}

export default function AdminCustomersPage() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let mounted = true;

    listAdminUsers()
      .then((data) => {
        if (!mounted) return;
        setUsers(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!mounted) return;
        setError('Unable to load customers. Check your connection and try refreshing.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => { mounted = false; };
  }, []);

  const filtered = search.trim()
    ? users.filter(u =>
        (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
        (u.email || '').toLowerCase().includes(search.toLowerCase())
      )
    : users;

  return (
    <section className="space-y-5">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Admin Console</p>
        <h2 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Customers</h2>
        <p className="text-sm text-stone-400">{loading ? 'Loading…' : `${users.length} registered account${users.length !== 1 ? 's' : ''}`}</p>
      </header>

      <div className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <div className="mb-4">
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email…"
            className="h-10 w-full max-w-sm rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                <th className="pb-3 pr-4">Customer</th>
                <th className="pb-3 pr-4">Email</th>
                <th className="pb-3 pr-4">Joined</th>
                <th className="pb-3 pr-4">Role</th>
                <th className="pb-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
                : filtered.length === 0
                  ? (
                    <tr>
                      <td className="py-6 text-sm text-stone-500" colSpan={5}>
                        {search ? 'No customers match your search.' : 'No customers yet.'}
                      </td>
                    </tr>
                  )
                  : filtered.map(u => (
                    <tr key={u._id || u.email} className="border-b border-brand-50 last:border-0">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={u.name || u.email} />
                          <span className="font-semibold text-brand-900">{u.name || '—'}</span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-stone-400">{u.email}</td>
                      <td className="py-3 pr-4 text-xs text-stone-400">
                        {u.createdAt
                          ? new Date(u.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                          : '—'
                        }
                      </td>
                      <td className="py-3 pr-4"><Badge label={u.role || 'user'} /></td>
                      <td className="py-3">
                        <Badge label={u.isActive === false ? 'Inactive' : 'Active'} />
                      </td>
                    </tr>
                  ))
              }
            </tbody>
          </table>
        </div>

        {!loading && error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
      </div>
    </section>
  );
}

