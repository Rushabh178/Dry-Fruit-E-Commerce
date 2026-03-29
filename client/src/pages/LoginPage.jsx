import { Link } from 'react-router-dom';

function LoginPage() {
  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-brand-200 bg-white/80 p-6 shadow-premium">
      <h2 className="text-xl font-semibold text-brand-900">Login</h2>
      <p className="mt-2 text-sm text-stone-700">Auth page scaffold only. JWT flow will be implemented next.</p>
      <p className="mt-4 text-sm text-stone-700">
        New here?{' '}
        <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
          Create an account
        </Link>
      </p>
    </section>
  );
}

export default LoginPage;
