import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import NotificationBell from '../components/staff/NotificationBell.jsx';
import useStaffNotifications from '../hooks/useStaffNotifications.js';
import usePermissions from '../hooks/usePermissions.js';
import ReadOnlyGuard from '../components/routes/ReadOnlyGuard.jsx';
import { ROLE_LABELS, clearAdminSession, getAdminRole } from '../services/admin/adminSession.js';

// `view`  → permission(s) needed to open the page and see it in the menu
// `write` → permission(s) needed to change anything on it (without them the page is read-only)
// `selfGated` → the page disables its own write controls (so tabs / filters keep working in read-only mode)
const NAV_LINKS = [
  { to: '/admin/dashboard', label: 'Dashboard', view: ['dashboard.view'], selfGated: true },
  { to: '/admin/products', label: 'Products', view: ['products.view'], write: ['products.create', 'products.edit', 'products.delete'] },
  { to: '/admin/orders', label: 'Orders', view: ['orders.view'], write: ['orders.update_status', 'orders.assign'] },
  { to: '/admin/finance', label: 'Finance', view: ['finance.view', 'accounting.view', 'accounting.reports', 'accounting.settings', 'accounting.payroll', 'accounting.journal', 'accounting.reconcile', 'accounting.unpost', 'accounting.redate', 'accounting.delete', 'accounting.audit'], write: ['payments.refund', 'accounting.purchases', 'accounting.journal', 'accounting.reconcile', 'accounting.unpost', 'accounting.redate', 'accounting.delete'], selfGated: true, section: true },
  { to: '/admin/customers', label: 'Customers', view: ['customers.view'], write: ['customers.manage'], selfGated: true },
  { to: '/admin/coupons', label: 'Coupons', view: ['coupons.view'], write: ['coupons.create', 'coupons.edit', 'coupons.delete'] },
  { to: '/admin/reviews', label: 'Reviews', view: ['reviews.view'], write: ['reviews.moderate'] },
  { to: '/admin/users', label: 'Users', view: ['users.view'], write: ['users.manage'], selfGated: true },
  { to: '/admin/admins', label: 'Staff', view: ['staff.view'], write: ['staff.manage'], selfGated: true },
  { to: '/admin/access', label: 'Access Control', view: ['access.view', 'access.manage'], write: ['access.manage'], selfGated: true },
  { to: '/admin/homepage', label: 'Homepage CMS', view: ['homepage.view'], write: ['homepage.edit'] },
  { to: '/admin/banners', label: 'Banners', view: ['banners.view'], write: ['banners.edit'] },
  { to: '/admin/delivery-areas', label: 'Delivery areas', view: ['areas.view', 'areas.edit'], write: ['areas.edit'], selfGated: true },
  { to: '/admin/inventory', label: 'Inventory', view: ['inventory.view'], write: ['inventory.update'] }
];

const ACTIVE_CLS   = 'bg-brand-100 font-semibold text-brand-900';
const INACTIVE_CLS = 'text-brand-600 hover:bg-brand-50 hover:text-brand-900';

function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const role = getAdminRole();
  const { summary } = useStaffNotifications();
  const { loading, can, group } = usePermissions();

  const allowed = (link) => {
    return can(...link.view);
  };

  const navLinks = useMemo(
    () => (loading ? [] : NAV_LINKS.filter(allowed)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loading, can, role]
  );

  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Sections with sub-pages (Finance) stay highlighted on every sub-page and use their own tabs.
  const current = NAV_LINKS.find((link) => (link.section ? location.pathname.startsWith(link.to) : location.pathname === link.to));
  const isReadOnlyPage = Boolean(current?.write) && !loading && !can(...current.write);

  function handleLogout() {
    clearAdminSession();
    navigate('/secure-admin-login', { replace: true });
  }

  // Not allowed on this page (e.g. an admin just removed the permission) → go to the first page they can use.
  if (!loading && current && !allowed(current)) {
    const fallback = navLinks[0]?.to;
    if (fallback && fallback !== location.pathname) return <Navigate to={fallback} replace />;
  }

  const roleLabel = group?.name && role !== 'admin' && role !== 'superadmin' ? group.name : ROLE_LABELS[role];

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#fffdf8_0%,_#f2e4cb_45%,_#e7cfab_100%)] text-brand-900">
      <a href="#admin-main" className="skip-link">Skip to content</a>
      <header role="banner" className="sticky top-0 z-40 border-b border-brand-200/70 bg-white/90 backdrop-blur no-print">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <Link to={navLinks[0]?.to || '/admin/dashboard'} className="group block min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 transition group-hover:text-brand-600 sm:text-xs">
              {roleLabel || 'Secure Zone'}
            </p>
            <h1 className="truncate text-xl font-semibold text-brand-900 transition group-hover:text-brand-700 sm:text-2xl">NutriGold Admin</h1>
          </Link>

          {/* Wide screens: the menu sits in the header. */}
          <nav aria-label="Admin navigation" className="hidden flex-wrap items-center justify-center gap-1 xl:flex">
            {navLinks.map(({ to, label, section }) => (
              <NavLink
                key={to}
                to={to}
                end={!section}
                className={({ isActive }) => `rounded-xl px-3 py-2 text-sm transition ${isActive ? ACTIVE_CLS : INACTIVE_CLS}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <NotificationBell summary={summary} linkTo="/admin/orders" />
            <button
              type="button"
              onClick={handleLogout}
              className="hidden rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700 transition hover:bg-brand-50 active:scale-95 sm:block"
            >
              Logout
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-200 bg-white text-brand-800 transition hover:bg-brand-50 xl:hidden"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>

        {/* Phones and tablets: a slide-down panel with big touch targets. */}
        {menuOpen ? (
          <div id="admin-mobile-menu" className="border-t border-brand-100 bg-white xl:hidden">
            <nav aria-label="Admin navigation (mobile)" className="mx-auto grid max-h-[70vh] w-full max-w-6xl grid-cols-2 gap-1.5 overflow-y-auto px-4 py-3 sm:grid-cols-3 sm:px-6 md:grid-cols-4">
              {navLinks.map(({ to, label, section }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={!section}
                  className={({ isActive }) => `flex min-h-[44px] items-center rounded-xl px-3 py-2 text-sm transition ${isActive ? ACTIVE_CLS : 'bg-brand-50/50 text-brand-700 hover:bg-brand-100'}`}
                >
                  {label}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="col-span-full flex min-h-[44px] items-center justify-center rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-brand-700 sm:hidden"
              >
                Logout
              </button>
            </nav>
          </div>
        ) : null}
      </header>

      <main id="admin-main" role="main" className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-10">
        {isReadOnlyPage ? (
          <>
            <p className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
              👁 Read-only access — your group can view this page but not make changes.
            </p>
            {current?.selfGated ? (
              <Outlet />
            ) : (
              <ReadOnlyGuard>
                <Outlet />
              </ReadOnlyGuard>
            )}
          </>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}

export default AdminLayout;
