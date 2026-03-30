import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getAddressBook } from '../../services/address/addressApi.js';
import { getVisibleCoupons } from '../../services/coupons/couponApi.js';
import { listMyOrders } from '../../services/orders/ordersApi.js';
import { useWishlist } from '../../contexts/WishlistContext.jsx';

const quickLinks = [
  { title: 'My Orders', to: '/account/orders', description: 'Track purchases and delivery updates.' },
  { title: 'Saved Addresses', to: '/account/addresses', description: 'Manage delivery locations and defaults.' },
  { title: 'My Wishlist', to: '/account/wishlist', description: 'Review products you saved for later.' },
  { title: 'Coupons', to: '/account/coupons', description: 'See offers available on your account.' }
];

function AccountHomePage() {
  const { user } = useAuth();
  const { itemCount: wishlistCount } = useWishlist();
  const [metrics, setMetrics] = useState({ orders: 0, addresses: 0, coupons: 0, delivered: 0 });

  useEffect(() => {
    let mounted = true;

    Promise.allSettled([listMyOrders(), getAddressBook(), getVisibleCoupons()]).then((results) => {
      if (!mounted) return;

      const orders = results[0].status === 'fulfilled' ? results[0].value : [];
      const addressBook = results[1].status === 'fulfilled' ? results[1].value : { addresses: [] };
      const coupons = results[2].status === 'fulfilled' ? results[2].value : [];

      setMetrics({
        orders: orders.length,
        addresses: (addressBook.addresses || []).length,
        coupons: coupons.filter((coupon) => !coupon.alreadyUsed).length,
        delivered: orders.filter((order) => order.orderStatus === 'Delivered').length
      });
    });

    return () => {
      mounted = false;
    };
  }, []);

  const initials = useMemo(() => {
    const base = String(user?.name || user?.fullName || 'C').trim();
    return base
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');
  }, [user]);

  const summaryCards = [
    { label: 'Orders', value: metrics.orders },
    { label: 'Delivered', value: metrics.delivered },
    { label: 'Addresses', value: metrics.addresses },
    { label: 'Wishlist', value: wishlistCount },
    { label: 'Active Coupons', value: metrics.coupons }
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">My Profile</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-900">Account Overview</h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-[28px] border border-brand-100 bg-[radial-gradient(circle_at_top_left,_#fff8ec_0%,_#f6e3c5_42%,_#edd3ad_100%)] p-5 shadow-premium">
          <div className="flex items-center gap-4">
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-800 text-xl font-semibold text-[#fff4df] shadow-lg">
              {initials}
            </div>
            <div>
              <p className="text-lg font-semibold text-brand-900">{user?.name || user?.fullName}</p>
              <p className="mt-1 text-sm text-stone-700">{user?.email}</p>
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Customer account</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          {summaryCards.map((card) => (
            <div key={card.label} className="rounded-[24px] border border-brand-100 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">{card.label}</p>
              <p className="mt-2 text-2xl font-semibold text-brand-900">{card.value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {quickLinks.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="rounded-[24px] border border-brand-100 bg-white p-4 transition hover:-translate-y-0.5 hover:border-brand-200"
          >
            <h3 className="text-lg font-semibold text-brand-900">{item.title}</h3>
            <p className="mt-1 text-sm text-stone-600">{item.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default AccountHomePage;
