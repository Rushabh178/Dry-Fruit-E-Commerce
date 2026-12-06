import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';

const accountLinks = [
  { to: '/account', label: 'Profile', end: true },
  { to: '/account/orders', label: 'Orders' },
  { to: '/account/wishlist', label: 'Wishlist' },
  { to: '/account/addresses', label: 'Addresses' }
];

function AccountLayout() {
  const { user, logout } = useAuth();

  return (
    <section className="space-y-3 pb-28 sm:space-y-5">
      <header className="overflow-hidden rounded-[24px] border border-white/80 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-4 sm:rounded-[30px] text-brand-50 shadow-premium sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-100">Account Center</p>
        <h1 className="mt-1.5 break-words text-xl font-semibold leading-tight sm:mt-2 sm:text-4xl">Welcome back, {user?.name || user?.fullName || 'Customer'}</h1>
        <p className="mt-1.5 hidden max-w-2xl text-sm text-brand-100/90 sm:block">
          Manage orders, addresses, wishlist, profile details, and saved offers from one place.
        </p>
      </header>

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[280px_1fr]">
        <aside className="space-y-2 rounded-[22px] border border-white/80 bg-white p-2.5 shadow-premium sm:p-4 lg:sticky lg:top-24 lg:h-fit">
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 lg:block lg:space-y-2">
            {accountLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `flex min-h-10 min-w-0 items-center justify-center rounded-full px-1 py-2 text-[12px] font-semibold transition sm:text-sm lg:w-full lg:justify-start lg:px-4 ${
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
            className="inline-flex min-h-10 w-full items-center justify-center rounded-full border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            Logout
          </button>
        </aside>

        <div className="min-w-0 rounded-[22px] border border-white/80 bg-white p-3 shadow-premium sm:rounded-[26px] sm:p-6">
          <Outlet />
        </div>
      </div>
    </section>
  );
}

export default AccountLayout;
