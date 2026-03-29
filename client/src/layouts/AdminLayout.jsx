import { Outlet } from 'react-router-dom';

function AdminLayout() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_#fffdf8_0%,_#f2e4cb_45%,_#e7cfab_100%)] text-brand-900">
      <a href="#admin-main" className="skip-link">Skip to content</a>
      <header role="banner" className="border-b border-brand-200/70 bg-white/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Secure Zone</p>
            <h1 className="text-2xl font-semibold text-brand-900">NutriGold Admin</h1>
          </div>
        </div>
      </header>

      <main id="admin-main" role="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}

export default AdminLayout;
