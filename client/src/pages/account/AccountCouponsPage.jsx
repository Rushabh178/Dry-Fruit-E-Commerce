import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { getVisibleCoupons } from '../../services/coupons/couponApi.js';

function formatCouponValue(coupon) {
  if (coupon.discountType === 'percentage') {
    return `${coupon.value}% OFF`;
  }

  return `₹${coupon.value} OFF`;
}

function AccountCouponsPage() {
  const [coupons, setCoupons] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getVisibleCoupons()
      .then((data) => setCoupons(data))
      .catch(() => setCoupons([]))
      .finally(() => setIsLoading(false));
  }, []);

  const copyCoupon = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`${code} copied.`);
    } catch (_error) {
      toast.error('Unable to copy coupon code.');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Coupons</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-900">Available Offers</h2>
      </div>

      {isLoading ? (
        <div className="h-24 animate-pulse rounded-[24px] bg-brand-50" />
      ) : coupons.length === 0 ? (
        <div className="rounded-[24px] border border-brand-100 bg-brand-50/70 p-4 text-sm text-stone-600">
          No coupons available right now.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {coupons.map((coupon) => (
            <article key={coupon._id} className="rounded-[24px] border border-brand-100 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">{coupon.code}</p>
                  <h3 className="mt-1 text-xl font-semibold text-brand-900">{formatCouponValue(coupon)}</h3>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${coupon.alreadyUsed ? 'bg-stone-100 text-stone-600' : 'bg-emerald-50 text-emerald-700'}`}>
                  {coupon.alreadyUsed ? 'Used' : 'Available'}
                </span>
              </div>
              <p className="mt-2 text-sm text-stone-600">Min. order ₹{coupon.minOrderValue.toLocaleString('en-IN')}</p>
              <p className="mt-1 text-xs text-stone-500">
                Expires {new Date(coupon.expiryDate).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
              </p>
              <p className="mt-1 text-xs text-stone-500">
                {coupon.remainingUses === null || coupon.remainingUses === undefined
                  ? 'Open to everyone until it expires'
                  : `Only ${coupon.remainingUses} left — first come, first served`}
                {coupon.perUserLimit > 1 ? ` · you can use it ${coupon.myRemainingUses ?? coupon.perUserLimit} more time(s)` : ''}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyCoupon(coupon.code)}
                  className="rounded-full border border-brand-200 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-800"
                >
                  Copy Code
                </button>
                {!coupon.alreadyUsed ? (
                  <Link
                    to={`/checkout?coupon=${encodeURIComponent(coupon.code)}`}
                    className="rounded-full bg-brand-800 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Apply at Checkout
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default AccountCouponsPage;
