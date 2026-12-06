import { useCallback, useEffect, useMemo, useState } from 'react';
import usePermissions from '../../hooks/usePermissions.js';
import { useLiveVersion } from '../../components/live/Live.jsx';
import { getAdminReviews, updateReview } from '../../services/reviews/reviewsApi.js';

const STATUS_TABS = ['all', 'visible', 'hidden', 'featured'];

const STATUS_COLOR = {
  approved: 'bg-green-100 text-green-800',
  hidden: 'bg-red-100 text-red-800'
};

function StarRating({ value }) {
  return (
    <div className="flex gap-0.5 text-amber-400">
      {[1, 2, 3, 4, 5].map((s) => (
        <span key={s} className={s <= value ? '' : 'opacity-20'}>
          ★
        </span>
      ))}
    </div>
  );
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const { can } = usePermissions();
  const readOnly = !can('reviews.moderate');

  const load = useCallback(async () => {
    try {
      const data = await getAdminReviews();
      setReviews(data);
    } catch (err) {
      console.error('Failed to load reviews', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const liveVersion = useLiveVersion();
  useEffect(() => {
    load();
  }, [load, liveVersion]);

  const tabCounts = useMemo(
    () => ({
      all: reviews.length,
      visible: reviews.filter((r) => r.status !== 'hidden').length,
      hidden: reviews.filter((r) => r.status === 'hidden').length,
      featured: reviews.filter((r) => r.featured).length
    }),
    [reviews]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews
      .filter((r) => {
        if (activeTab === 'featured') return r.featured;
        if (activeTab === 'visible') return r.status !== 'hidden';
        if (activeTab === 'hidden') return r.status === 'hidden';
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return r.productName?.toLowerCase().includes(q) || r.userName?.toLowerCase().includes(q);
      });
  }, [reviews, activeTab, search]);

  async function handleUpdate(productId, reviewId, payload) {
    try {
      await updateReview(productId, reviewId, payload);
      setReviews((prev) =>
        prev.map((r) => {
          if (r.reviewId !== reviewId) return r;
          const updated = { ...r, ...payload };
          if (payload.featured === true) updated.status = 'approved';
          return updated;
        })
      );
    } catch (err) {
      alert(err?.response?.data?.message || err.message || 'Failed to update review');
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-brand-900">Reviews</h1>
        <span className="text-sm text-brand-600">{reviews.length} total</span>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            data-ro-ok
            onClick={() => setActiveTab(tab)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ${
              activeTab === tab
                ? 'bg-brand-800 text-white'
                : 'bg-white/80 text-brand-700 hover:bg-brand-50'
            }`}
          >
            {tab}{' '}
            <span className="ml-1 text-xs opacity-70">({tabCounts[tab]})</span>
          </button>
        ))}
      </div>

      {/* Search */}
      <input
        type="search"
        placeholder="Search by product or customer name…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full rounded-2xl border border-brand-200 bg-white/90 px-4 py-2.5 text-sm text-brand-900 placeholder-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-400"
      />

      {/* Table */}
      {loading ? (
        <div className="py-16 text-center text-brand-600">Loading reviews…</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-brand-200/60 bg-white/90 shadow-premium">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-brand-100 bg-brand-50/60 text-left text-xs uppercase tracking-wide text-brand-600">
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Rating</th>
                <th className="px-4 py-3">Review</th>
                <th className="px-4 py-3">Status</th>
                {!readOnly && <th className="px-4 py-3">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={readOnly ? 5 : 6} className="px-4 py-12 text-center text-brand-500">
                    No reviews found.
                  </td>
                </tr>
              )}
              {filtered.map((review) => (
                <tr
                  key={review.id}
                  className="border-b border-brand-50 last:border-0 hover:bg-brand-50/30 transition"
                >
                  <td className="px-4 py-3 font-medium text-brand-900 max-w-[140px] truncate">
                    {review.productName}
                  </td>

                  <td className="px-4 py-3 text-brand-700">{review.userName}</td>

                  <td className="px-4 py-3">
                    <StarRating value={review.rating} />
                  </td>

                  <td className="px-4 py-3 text-brand-700 max-w-[240px]">
                    <p className="line-clamp-2">{review.comment}</p>
                  </td>

                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_COLOR[review.status] || 'bg-brand-100 text-brand-700'}`}
                      >
                        {review.status === 'hidden' ? 'hidden' : 'visible'}
                      </span>
                      {review.featured && (
                        <span className="inline-block rounded-full bg-purple-100 px-2 py-0.5 text-xs font-semibold text-purple-800">
                          featured
                        </span>
                      )}
                    </div>
                  </td>

                  {!readOnly && <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {review.status === 'hidden' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(review.productId, review.reviewId, { status: 'approved' })
                          }
                          className="rounded-lg bg-green-100 px-2 py-1 text-xs font-semibold text-green-800 transition hover:bg-green-200"
                        >
                          Show
                        </button>
                      )}
                      {review.status !== 'hidden' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(review.productId, review.reviewId, { status: 'hidden' })
                          }
                          className="rounded-lg bg-red-100 px-2 py-1 text-xs font-semibold text-red-800 transition hover:bg-red-200"
                        >
                          Hide
                        </button>
                      )}
                      {review.featured ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(review.productId, review.reviewId, { featured: false })
                          }
                          className="rounded-lg bg-brand-100 px-2 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-200"
                        >
                          Unfeature
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdate(review.productId, review.reviewId, { featured: true })
                          }
                          className="rounded-lg bg-purple-100 px-2 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-200"
                        >
                          Feature
                        </button>
                      )}
                    </div>
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
