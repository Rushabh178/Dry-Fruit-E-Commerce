import { motion } from 'framer-motion';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import CartDrawer from '../components/navigation/CartDrawer.jsx';
import { useCart } from '../contexts/CartContext.jsx';
import { gradientSurfaces, uiTheme } from '../theme/uiTheme.js';

function MainLayout() {
  const [isCartOpen, setIsCartOpen] = useState(false);
  const { itemCount } = useCart();

  const navLinkClass = ({ isActive }) =>
    `rounded-full px-3 py-2 text-sm font-medium transition ${
      isActive ? 'bg-brand-100 text-brand-800' : 'text-stone-700 hover:text-brand-700'
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `flex flex-col items-center gap-1 rounded-2xl px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
      isActive ? 'bg-brand-100 text-brand-800' : 'text-stone-600'
    }`;

  return (
    <div className={`min-h-screen text-stone-900 ${gradientSurfaces.page}`}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-brand-200/70 bg-white/80 backdrop-blur-xl" role="banner">
        <div className="border-b border-brand-200/40 bg-[#fff9ef]/80 px-4 py-1.5 text-center text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700 sm:px-6">
          Free express delivery for orders above $45
        </div>
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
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
            </NavLink>
            <NavLink to="/login" className={navLinkClass}>
              Login
            </NavLink>
          </nav>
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
        className="fixed bottom-4 left-1/2 z-20 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 rounded-[22px] border border-white/70 bg-white/92 p-2 shadow-premium sm:hidden"
        aria-label="Mobile"
      >
        <div className="grid grid-cols-5 gap-2">
          <NavLink to="/" className={mobileLinkClass}>
            Home
          </NavLink>
          <NavLink to="/products" className={mobileLinkClass}>
            Shop
          </NavLink>
          <NavLink to="/cart" className={mobileLinkClass}>
            Cart
          </NavLink>
          <NavLink to="/wishlist" className={mobileLinkClass}>
            Wish
          </NavLink>
          <NavLink to="/login" className={mobileLinkClass}>
            Login
          </NavLink>
        </div>
      </nav>

      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </div>
  );
}

export default MainLayout;
