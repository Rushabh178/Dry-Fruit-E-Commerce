import { Link } from 'react-router-dom';

function NotFoundPage() {
  return (
    <section className="space-y-3">
      <h2 className="text-2xl font-semibold text-brand-900">Page Not Found</h2>
      <p className="text-sm text-stone-700">The route does not exist.</p>
      <Link to="/" className="inline-block rounded-full bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white">
        Go Home
      </Link>
    </section>
  );
}

export default NotFoundPage;
