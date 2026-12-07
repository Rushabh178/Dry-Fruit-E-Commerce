import GstNote from '../../components/common/GstNote.jsx';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { listMyOrders } from '../../services/orders/ordersApi.js';

const PAGE_SIZE = 5;
const ORDER_FILTERS = ['All', 'Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled'];

function getStatusTone(status) {
  if (status === 'Delivered') return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  if (status === 'Cancelled') return 'border-rose-300 bg-rose-50 text-rose-700';
  if (status === 'Out for Delivery') return 'border-amber-300 bg-amber-50 text-amber-700';
  return 'border-brand-200 bg-brand-50 text-brand-700';
}

function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let mounted = true;

    listMyOrders()
      .then((data) => {
        if (!mounted) return;
        setOrders(data);
      })
      .catch(() => {
        if (!mounted) return;
        setOrders([]);
      })
      .finally(() => {
        if (!mounted) return;
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const filteredOrders = orders.filter((order) => {
    const matchesFilter = activeFilter === 'All' || order.orderStatus === activeFilter;
    const searchValue = query.trim().toLowerCase();
    const matchesQuery =
      !searchValue ||
      String(order._id).toLowerCase().includes(searchValue) ||
      String(order.orderStatus || '').toLowerCase().includes(searchValue);

    return matchesFilter && matchesQuery;
  });

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedOrders = filteredOrders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <section className="space-y-5 pb-20">
      <h1 className="text-3xl font-semibold text-brand-900">My Orders</h1>
      <div className="rounded-[24px] border border-white/80 bg-white/90 p-5 shadow-premium">
        <p className="text-sm text-stone-700">Track your purchases with live timeline updates.</p>

        <div className="mt-4 space-y-3">
          <input
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search by order ID or status"
            className="h-11 w-full rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-sm text-brand-900 outline-none transition focus:border-brand-500"
          />

          <div className="flex gap-2 overflow-x-auto pb-1">
            {ORDER_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => {
                  setActiveFilter(filter);
                  setPage(1);
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  activeFilter === filter
                    ? 'border-brand-300 bg-brand-800 text-white'
                    : 'border-brand-200 bg-white text-brand-800'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="mt-4 space-y-3">
            {[1, 2, 3].map((key) => (
              <div key={key} className="h-20 animate-pulse rounded-2xl bg-brand-50" />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-700">
            No orders match this filter yet.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {paginatedOrders.map((order, index) => (
              <motion.article
                key={order._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
                className="rounded-2xl border border-brand-100 bg-brand-50/70 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-brand-900">Order #{String(order._id).slice(-8).toUpperCase()}</p>
                    <p className="text-xs text-brand-700">
                      Placed on {new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${getStatusTone(order.orderStatus)}`}>
                    {order.orderStatus}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-brand-900">₹{Number(order.total || 0).toLocaleString('en-IN')}</p>
                    <GstNote tax={order.tax} />
                  </div>
                  <Link
                    to={`/orders/${order._id}/tracking`}
                    className="rounded-full bg-brand-800 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Track
                  </Link>
                </div>
              </motion.article>
            ))}

            {totalPages > 1 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand-100 bg-brand-50/40 p-3">
                <p className="text-xs font-medium text-stone-600">
                  Page {currentPage} of {totalPages}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={currentPage === 1}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 disabled:opacity-50"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                    disabled={currentPage === totalPages}
                    className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

export default OrdersPage;
