import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp, staggerContainer } from '../components/motion/animations.js';
import { SkeletonRow } from '../components/loaders/SkeletonCard.jsx';
import { listProducts } from '../services/products/productsApi.js';

const revenueKpis = [
  { label: 'Today Revenue', value: '$2,480', trend: '+12.4%' },
  { label: 'Weekly Revenue', value: '$14,920', trend: '+8.1%' },
  { label: 'Avg. Order Value', value: '$38.60', trend: '+3.6%' },
  { label: 'Conversion Rate', value: '4.3%', trend: '+0.9%' }
];

const orders = [
  { id: '#ORD-1092', customer: 'Aarav Patel', total: '$62.00', payment: 'Card', state: 'Processing' },
  { id: '#ORD-1091', customer: 'Nisha Rao', total: '$45.00', payment: 'UPI', state: 'Packed' },
  { id: '#ORD-1090', customer: 'Rohan Shah', total: '$89.00', payment: 'Card', state: 'Delivered' }
];

const users = [
  { name: 'Aria Mehta', email: 'aria@example.com', orders: 16, tier: 'Gold' },
  { name: 'Kabir Rao', email: 'kabir@example.com', orders: 8, tier: 'Silver' },
  { name: 'Zara Khan', email: 'zara@example.com', orders: 21, tier: 'Platinum' }
];

const inventoryAlerts = [
  { item: 'Pistachio Hearts 350g', reason: 'Stock below reorder threshold', severity: 'High' },
  { item: 'Dates Premium Jar', reason: 'Batch expiry in 15 days', severity: 'Medium' },
  { item: 'Walnut Halves 450g', reason: 'Supplier delay warning', severity: 'Low' }
];

function SectionCard({ title, children }) {
  return (
    <motion.section
      variants={fadeUp}
      whileHover={{ y: -2 }}
      className="rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6"
    >
      <h2 className="text-2xl font-semibold text-brand-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : '₹0';
}

function getProductStatus(product) {
  if (Number(product.stock) < 1) return 'Out of Stock';
  if (Number(product.stock) < 20) return 'Low Stock';
  return 'Active';
}

function AdminDashboardPage() {
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');

  useEffect(() => {
    let mounted = true;

    listProducts()
      .then((data) => {
        if (!mounted) return;
        setProducts(Array.isArray(data) ? data.slice(0, 5) : []);
      })
      .catch(() => {
        if (!mounted) return;
        setProducts([]);
        setProductsError('Unable to load products.');
      })
      .finally(() => {
        if (mounted) {
          setProductsLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <motion.div
      className="space-y-5 pb-20 sm:space-y-6"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      <motion.header variants={fadeUp} className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Admin Console</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Premium Dashboard</h1>
      </motion.header>

      <motion.section variants={staggerContainer} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {revenueKpis.map((kpi) => (
          <motion.article
            key={kpi.label}
            variants={fadeUp}
            whileHover={{ y: -2, scale: 1.01 }}
            className="rounded-[20px] border border-brand-100 bg-gradient-to-br from-white to-brand-50 p-4 shadow-premium"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">{kpi.label}</p>
            <p className="mt-2 text-2xl font-semibold text-brand-900">{kpi.value}</p>
            <p className="mt-1 text-sm font-medium text-emerald-700">{kpi.trend}</p>
          </motion.article>
        ))}
      </motion.section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <SectionCard title="Product Management">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-brand-700">
                  <th className="pb-2 font-semibold">Product</th>
                  <th className="pb-2 font-semibold">Category</th>
                  <th className="pb-2 font-semibold">Price</th>
                  <th className="pb-2 font-semibold">Stock</th>
                  <th className="pb-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {productsLoading
                  ? Array.from({ length: 3 }).map((_, index) => <SkeletonRow key={`dashboard-product-${index}`} cols={5} />)
                  : products.map((product) => (
                  <tr key={product.name} className="border-b border-brand-50 last:border-0">
                    <td className="py-3 font-medium text-brand-900">{product.name}</td>
                    <td className="py-3 text-stone-700">{product.category}</td>
                    <td className="py-3 text-stone-700">{formatCurrency(product.price)}</td>
                    <td className="py-3 text-stone-700">{product.stock}</td>
                    <td className="py-3">
                      <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                        {getProductStatus(product)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!productsLoading && productsError ? <p className="mt-3 text-sm text-rose-700">{productsError}</p> : null}
        </SectionCard>

        <SectionCard title="Inventory Alerts">
          <div className="space-y-3">
            {inventoryAlerts.map((alert) => (
              <article key={alert.item} className="rounded-2xl border border-brand-100 bg-brand-50/70 p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold text-brand-900">{alert.item}</p>
                  <span className="rounded-full border border-brand-200 bg-white px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-brand-700">
                    {alert.severity}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-700">{alert.reason}</p>
              </article>
            ))}
          </div>
        </SectionCard>
      </div>

      <SectionCard title="Order Table">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 text-brand-700">
                <th className="pb-2 font-semibold">Order ID</th>
                <th className="pb-2 font-semibold">Customer</th>
                <th className="pb-2 font-semibold">Total</th>
                <th className="pb-2 font-semibold">Payment</th>
                <th className="pb-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-brand-50 last:border-0">
                  <td className="py-3 font-semibold text-brand-900">{order.id}</td>
                  <td className="py-3 text-stone-700">{order.customer}</td>
                  <td className="py-3 text-stone-700">{order.total}</td>
                  <td className="py-3 text-stone-700">{order.payment}</td>
                  <td className="py-3">
                    <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                      {order.state}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="User Table">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 text-brand-700">
                <th className="pb-2 font-semibold">User</th>
                <th className="pb-2 font-semibold">Email</th>
                <th className="pb-2 font-semibold">Orders</th>
                <th className="pb-2 font-semibold">Tier</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.email} className="border-b border-brand-50 last:border-0">
                  <td className="py-3 font-medium text-brand-900">{user.name}</td>
                  <td className="py-3 text-stone-700">{user.email}</td>
                  <td className="py-3 text-stone-700">{user.orders}</td>
                  <td className="py-3">
                    <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                      {user.tier}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </motion.div>
  );
}

export default AdminDashboardPage;
