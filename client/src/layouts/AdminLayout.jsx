import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';

const NAV_LINKS = [
  { to: '/admin/dashboard', label: 'Dashboard' },
  { to: '/admin/products', label: 'Products' },
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/coupons', label: 'Coupons' },
  { to: '/admin/reviews', label: 'Reviews' },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/admins', label: 'Admins' },
  { to: '/admin/homepage', label: 'Homepage CMS' },
  { to: '/admin/banners', label: 'Banners' },
  { to: '/admin/inventory', label: 'Inventory' }
];

const ACTIVE_CLS   = 'bg-brand-100 font-semibold text-brand-900';
const INACTIVE_CLS = 'text-brand-600 hover:bg-brand-50 hover:text-brand-900';

function AdminLayout() {
  const navigate = useNavigate();

  function handleLogout() {
    localStorage.removeItem('admin_access_token');
    navigate('/secure-admin-login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#fffdf8_0%,_#f2e4cb_45%,_#e7cfab_100%)] text-brand-900">
      <a href="#admin-main" className="skip-link">Skip to content</a>
      <header role="banner" className="border-b border-brand-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/admin/dashboard" className="group block">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 transition group-hover:text-brand-600">Secure Zone</p>
            <h1 className="text-2xl font-semibold text-brand-900 transition group-hover:text-brand-700">NutriGold Admin</h1>
          </Link>

          <nav aria-label="Admin navigation" className="flex flex-wrap items-center gap-1">
            {NAV_LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2 text-sm transition ${isActive ? ACTIVE_CLS : INACTIVE_CLS}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 active:scale-95"
          >
            Logout
          </button>
        </div>
      </header>

      <main id="admin-main" role="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}

export default AdminLayout;
