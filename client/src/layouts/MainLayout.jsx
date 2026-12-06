import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import CartDrawer from '../components/navigation/CartDrawer.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useCart } from '../contexts/CartContext.jsx';
import { useWishlist } from '../contexts/WishlistContext.jsx';
import { gradientSurfaces, uiTheme } from '../theme/uiTheme.js';

const profileLinks = [
  { to: '/account', label: 'Profile' },
  { to: '/account/orders', label: 'Orders' },
  { to: '/account/wishlist', label: 'Wishlist' },
  { to: '/account/addresses', label: 'Addresses' }
];

function MainLayout() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const { itemCount } = useCart();
  const { itemCount: wishlistCount } = useWishlist();

  const initials = user?.name
    ? user.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('')
    : 'U';

  const navLinkClass = ({ isActive }) =>
    `rounded-full px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-brand-100 text-brand-800' : 'text-stone-700 hover:text-brand-700'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `flex flex-col items-center gap-1 rounded-2xl px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
      isActive ? 'bg-brand-100 text-brand-800' : 'text-stone-600'
    }`;

  useEffect(() => {
    setIsProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isProfileOpen) {
      return undefined;
    }

    const handlePointerDown = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setIsProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isProfileOpen]);

  function handleLogout() {
    setIsProfileOpen(false);
    logout();
    navigate('/', { replace: true });
  }

  return (
    <div className={`min-h-screen text-stone-900 ${gradientSurfaces.page}`}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-brand-200/70 bg-white/80 backdrop-blur-xl" role="banner">
        <div className="border-b border-brand-200/40 bg-[#fff9ef]/80 px-4 py-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 sm:px-6">
          Free express delivery for orders above ₹1,000
        </div>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <NavLink to="/" className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-800 text-sm font-bold text-[#f8ead0]">
              NG
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-semibold tracking-tight text-brand-800">NutriGold</span>
              <span className="block text-[10px] uppercase tracking-[0.16em] text-brand-600">Luxury Pantry</span>
            </span>
          </NavLink>
          <nav className="hidden items-center gap-2 text-sm font-medium sm:flex" aria-label="Primary">
            <NavLink to="/products" className={navLinkClass}>
              Shop
            </NavLink>
            <NavLink to="/cart" className={navLinkClass}>
              Cart
            </NavLink>
            <NavLink to="/wishlist" className={navLinkClass}>
              Wishlist
              {wishlistCount > 0 ? (
                <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                  {wishlistCount}
                </span>
              ) : null}
            </NavLink>
          </nav>

          <div className="relative shrink-0" ref={profileRef}>
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsProfileOpen((open) => !open)}
                  className="flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-2.5 py-1.5 text-sm font-medium text-brand-800 transition hover:border-brand-300 hover:text-brand-900"
                  aria-label="Open profile menu"
                  aria-expanded={isProfileOpen}
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-xs font-bold text-[#f8ead0]">
                    {initials}
                  </span>
                  <span className="hidden text-sm font-semibold sm:inline">Profile</span>
                  <svg className={`h-4 w-4 transition ${isProfileOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isProfileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="absolute right-0 z-50 mt-2 min-w-52 rounded-2xl border border-brand-200 bg-white/95 shadow-lg backdrop-blur-md"
                  >
                    <div className="border-b border-brand-100 px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-brand-700">Account</p>
                      <p className="mt-1 text-sm font-medium text-brand-900">{user?.name || user?.fullName}</p>
                      <p className="text-xs text-stone-500">{user?.email}</p>
                    </div>
                    <nav className="space-y-1 p-2">
                      {profileLinks.map((link) => (
                        <NavLink
                          key={link.to}
                          to={link.to}
                          className={({ isActive }) =>
                            `block rounded-lg px-3 py-2 text-sm font-medium transition ${
                              isActive ? 'bg-brand-100 text-brand-800' : 'text-stone-700 hover:bg-brand-50/60'
                            }`
                          }
                        >
                          {link.label}
                        </NavLink>
                      ))}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full rounded-lg border-t border-brand-100 px-3 py-2 text-left text-sm font-medium text-rose-700 transition hover:bg-rose-50"
                      >
                        Logout
                      </button>
                    </nav>
                  </motion.div>
                )}
              </>
            ) : (
              <NavLink
                to="/login"
                className="inline-flex items-center rounded-full border border-brand-200 bg-white/80 px-4 py-2 text-sm font-semibold text-brand-800 transition hover:border-brand-300 hover:text-brand-900"
              >
                Login
              </NavLink>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className={`mx-auto w-full max-w-6xl ${uiTheme.spacing.page} luxury-grid`}>
        <Outlet />
      </main>

      <motion.button
        type="button"
        onClick={() => setIsCartOpen(true)}
        whileTap={{ scale: 0.95 }}
        whileHover={{ scale: 1.03 }}
        aria-label="Open cart drawer"
        className="fixed bottom-24 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-brand-800 px-5 py-3 text-sm font-semibold text-white shadow-premium transition sm:bottom-6 sm:right-6"
      >
        Cart
        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-[#f8e6ca] px-1.5 py-0.5 text-xs font-bold text-brand-900">
          {itemCount}
        </span>
      </motion.button>

      <nav
        className="fixed bottom-4 left-1/2 z-20 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 rounded-[22px] border border-brand-200 bg-white p-2 shadow-[0_8px_30px_rgba(60,35,10,0.22)] sm:hidden"
        aria-label="Mobile"
      >
        <div className="grid grid-cols-4 gap-1.5">
          <NavLink to="/" className={mobileLinkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={mobileLinkClass}>
            Shop
          </NavLink>
          <NavLink to="/wishlist" className={mobileLinkClass}>
            <span className="relative">
              Wishlist
              {wishlistCount > 0 ? (
                <span className="absolute -right-4 -top-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-4 text-white">
                  {wishlistCount}
                </span>
              ) : null}
            </span>
          </NavLink>
          <NavLink to={isAuthenticated ? '/account' : '/login'} className={mobileLinkClass}>
            {isAuthenticated ? 'Account' : 'Login'}
          </NavLink>
        </div>
      </nav>

      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </div>
  );
}

export default MainLayout;
