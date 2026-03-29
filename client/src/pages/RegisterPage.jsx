import { Link } from 'react-router-dom';

function RegisterPage() {
  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-brand-200 bg-white/80 p-6 shadow-premium">
      <h2 className="text-xl font-semibold text-brand-900">Create Account</h2>
      <p className="mt-2 text-sm text-stone-700">Registration route is ready. Form and API logic not added yet.</p>
      <p className="mt-4 text-sm text-stone-700">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
          Sign in
        </Link>
      </p>
    </section>
  );
}

export default RegisterPage;
