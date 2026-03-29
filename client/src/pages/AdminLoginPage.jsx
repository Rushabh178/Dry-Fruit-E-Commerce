import { Link } from 'react-router-dom';

function AdminLoginPage() {
  return (
    <section className="mx-auto w-full max-w-md rounded-[24px] border border-white/80 bg-white/90 p-6 shadow-premium">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Restricted Access</p>
      <h2 className="mt-2 text-2xl font-semibold text-brand-900">Admin Login</h2>
      <p className="mt-2 text-sm text-stone-700">
        Use admin credentials to access dashboard, order controls, and product management.
      </p>
      <div className="mt-5 space-y-3">
        <input
          type="email"
          placeholder="Admin email"
          className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm outline-none"
        />
        <input
          type="password"
          placeholder="Password"
          className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm outline-none"
        />
      </div>
      <button type="button" className="mt-5 w-full rounded-full bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white">
        Continue to Admin
      </button>
      <Link to="/" className="mt-3 inline-flex text-sm font-semibold text-brand-700">
        Back to Store
      </Link>
    </section>
  );
}

export default AdminLoginPage;
