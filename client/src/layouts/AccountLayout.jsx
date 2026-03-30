import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

const accountLinks = [
  { to: '/account', label: 'My Profile', end: true },
  { to: '/account/orders', label: 'My Orders' },
  { to: '/account/wishlist', label: 'My Wishlist' },
  { to: '/account/addresses', label: 'Saved Addresses' },
  { to: '/account/profile', label: 'Profile Edit' },
  { to: '/account/coupons', label: 'Coupons' }
];

function AccountLayout() {
  const { user, logout } = useAuth();

  return (
    <section className="space-y-5 pb-24">
      <header className="overflow-hidden rounded-[30px] border border-white/80 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-5 text-brand-50 shadow-premium sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-100">Account Center</p>
        <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Welcome back, {user?.name || user?.fullName || 'Customer'}</h1>
        <p className="mt-2 max-w-2xl text-sm text-brand-100/90">
          Manage orders, addresses, wishlist, profile details, and saved offers from one place.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-3 rounded-[26px] border border-white/80 bg-white/90 p-4 shadow-premium lg:sticky lg:top-24 lg:h-fit">
          <div className="flex gap-2 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible">
            {accountLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-sm font-semibold transition lg:flex lg:w-full ${
                    isActive
                      ? 'bg-brand-800 text-white'
                      : 'border border-brand-200 bg-brand-50/70 text-brand-800 hover:bg-brand-100'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>

          <button
            type="button"
            onClick={logout}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            Logout
          </button>
        </aside>

        <div className="min-w-0 rounded-[26px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6">
          <Outlet />
        </div>
      </div>
    </section>
  );
}

export default AccountLayout;
