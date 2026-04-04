import { Link } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { getAddressBook } from '../../services/address/addressApi.js';
import { getVisibleCoupons } from '../../services/coupons/couponApi.js';
import { listMyOrders } from '../../services/orders/ordersApi.js';
import { updateMyProfile } from '../../services/users/userApi.js';
import { useWishlist } from '../../contexts/WishlistContext.jsx';

const quickLinks = [
  { title: 'My Orders', to: '/account/orders', description: 'Track purchases and delivery updates.' },
  { title: 'Saved Addresses', to: '/account/addresses', description: 'Manage delivery locations and defaults.' },
  { title: 'My Wishlist', to: '/account/wishlist', description: 'Review products you saved for later.' },
  { title: 'Coupons', to: '/account/coupons', description: 'See offers available on your account.' }
];

function AccountHomePage() {
  const { user, updateCurrentUser } = useAuth();
  const { itemCount: wishlistCount } = useWishlist();
  const [metrics, setMetrics] = useState({ orders: 0, addresses: 0, coupons: 0, delivered: 0 });
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || user?.fullName || '',
    email: user?.email || ''
  });

  useEffect(() => {
    setProfileForm({
      name: user?.name || user?.fullName || '',
      email: user?.email || ''
    });
  }, [user]);

  useEffect(() => {
    let mounted = true;

    Promise.allSettled([listMyOrders(), getAddressBook(), getVisibleCoupons()]).then((results) => {
      if (!mounted) return;

      const orders = results[0].status === 'fulfilled' ? results[0].value : [];
      const addressBook = results[1].status === 'fulfilled' ? results[1].value : { addresses: [] };
      const coupons = results[2].status === 'fulfilled' ? results[2].value : [];
      const nextAddresses = addressBook.addresses || [];

      setOrders(orders);
      setAddresses(nextAddresses);

      setMetrics({
        orders: orders.length,
        addresses: nextAddresses.length,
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

  const recentOrders = orders.slice(0, 4);
  const savedAddresses = addresses.slice(0, 3);

  const handleProfileField = (field) => (event) => {
    setProfileForm((current) => ({
      ...current,
      [field]: event.target.value
    }));
  };

  const handleProfileSubmit = async (event) => {
    event.preventDefault();
    setIsSavingProfile(true);

    try {
      const updatedUser = await updateMyProfile({
        name: profileForm.name,
        email: profileForm.email
      });
      updateCurrentUser(updatedUser);
      toast.success('Profile updated successfully.');
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Unable to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">My Profile</p>
        <h2 className="mt-1 text-2xl font-semibold text-brand-900">Profile Dashboard</h2>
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

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <form onSubmit={handleProfileSubmit} className="space-y-4 rounded-[24px] border border-brand-100 bg-white p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Editable Info</p>
            <h3 className="mt-1 text-xl font-semibold text-brand-900">Profile Details</h3>
          </div>

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Full Name</span>
            <input
              type="text"
              value={profileForm.name}
              onChange={handleProfileField('name')}
              className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
            />
          </label>

          <label className="block space-y-1 text-sm font-medium text-stone-700">
            <span>Email</span>
            <input
              type="email"
              value={profileForm.email}
              onChange={handleProfileField('email')}
              className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
            />
          </label>

          <button
            type="submit"
            disabled={isSavingProfile}
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-900 disabled:opacity-70"
          >
            {isSavingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>

        <section className="space-y-3 rounded-[24px] border border-brand-100 bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Saved Addresses</p>
              <h3 className="mt-1 text-xl font-semibold text-brand-900">Delivery Locations</h3>
            </div>
            <Link to="/account/addresses" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
              Manage
            </Link>
          </div>

          {savedAddresses.length === 0 ? (
            <p className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-stone-600">
              No saved addresses yet.
            </p>
          ) : (
            savedAddresses.map((address) => (
              <article key={address._id} className="rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
                <p className="text-sm font-semibold text-brand-900">
                  {address.fullName} {address.isDefault ? '• Default' : ''}
                </p>
                <p className="mt-1 text-sm text-stone-600">
                  {address.street}, {address.city}, {address.state} - {address.pincode}
                </p>
                <p className="mt-1 text-xs text-stone-500">{address.phone}</p>
              </article>
            ))
          )}
        </section>
      </div>

      <section className="space-y-3 rounded-[24px] border border-brand-100 bg-white p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">Order History</p>
            <h3 className="mt-1 text-xl font-semibold text-brand-900">Recent Orders</h3>
          </div>
          <Link to="/account/orders" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
            View all
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <p className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-stone-600">
            You have not placed any orders yet.
          </p>
        ) : (
          <div className="space-y-3">
            {recentOrders.map((order) => (
              <article key={order._id} className="rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-brand-900">
                      Order #{String(order._id).slice(-8).toUpperCase()}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      {new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-brand-900">
                      ₹{Number(order.total || 0).toLocaleString('en-IN')}
                    </p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-brand-700">
                      {order.orderStatus}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default AccountHomePage;
