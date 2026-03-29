import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useParams } from 'react-router-dom';
import { getProductReviews, submitProductReview } from '../services/orders/ordersApi.js';

function ProductPage() {
  const { productSlug = 'premium-almonds' } = useParams();
  const [reviews, setReviews] = useState([]);
  const [comment, setComment] = useState('');

  useEffect(() => {
    getProductReviews(productSlug)
      .then((data) => setReviews(data))
      .catch(() => {
        setReviews([]);
      });
  }, [productSlug]);

  const submitReview = async (event) => {
    event.preventDefault();
    if (!comment.trim()) {
      toast.error('Please add a review comment first.');
      return;
    }

    try {
      const review = await submitProductReview(productSlug, { rating: 5, comment });
      setReviews((current) => [review, ...current]);
      setComment('');
      toast.success('Review submitted');
    } catch (_error) {
      toast.error('Unable to submit review right now.');
    }
  };

  return (
    <section className="space-y-5 pb-20">
      <h2 className="text-2xl font-semibold text-brand-900">Product Details</h2>
      <p className="text-sm text-stone-700">Reviews and product feedback are now integrated.</p>

      <article className="rounded-[24px] border border-white/80 bg-white/85 p-4 shadow-premium">
        <h3 className="text-xl font-semibold text-brand-900">Customer Reviews</h3>
        <form className="mt-3 space-y-3" onSubmit={submitReview}>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            placeholder="Share your experience with this product"
            className="w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-sm outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
          >
            Submit Review
          </button>
        </form>

        <div className="mt-4 space-y-3">
          {reviews.length === 0 ? <p className="text-sm text-stone-600">No reviews yet.</p> : null}
          {reviews.map((review) => (
            <div key={review.id || review.createdAt} className="rounded-2xl border border-brand-100 bg-brand-50/70 p-3">
              <p className="text-sm font-semibold text-brand-900">{review.author}</p>
              <p className="text-xs text-brand-700">Rating: {review.rating}/5</p>
              <p className="mt-1 text-sm text-stone-700">{review.comment}</p>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

export default ProductPage;
