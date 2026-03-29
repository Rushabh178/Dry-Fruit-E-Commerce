import { useState } from 'react';
import { motion } from 'framer-motion';
import { fadeUp, staggerContainer } from '../../components/motion/animations.js';

// ── Static demo data ────────────────────────────────────────────────────────

const kpis = [
  { label: 'Today Revenue',    value: '₹2,48,000',  trend: '+12.4%', up: true },
  { label: 'Weekly Revenue',   value: '₹14,92,000', trend: '+8.1%',  up: true },
  { label: 'Avg. Order Value', value: '₹3,860',     trend: '+3.6%',  up: true },
  { label: 'Total Orders',     value: '386',         trend: '+21',    up: true },
  { label: 'Active Users',     value: '1,204',       trend: '+47',    up: true },
  { label: 'Conversion Rate',  value: '4.3%',        trend: '+0.9%',  up: true },
];

const ORDER_STATUSES = ['Pending', 'Processing', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

const INITIAL_ORDERS = [
  { id: '#ORD-1095', customer: 'Aarav Patel',  date: '12 Jul 2025', total: '₹6,200', payment: 'Card', status: 'Processing' },
  { id: '#ORD-1094', customer: 'Nisha Rao',    date: '12 Jul 2025', total: '₹4,500', payment: 'UPI',  status: 'Packed'     },
  { id: '#ORD-1093', customer: 'Rohan Shah',   date: '11 Jul 2025', total: '₹8,900', payment: 'Card', status: 'Delivered'  },
  { id: '#ORD-1092', customer: 'Priya Menon',  date: '11 Jul 2025', total: '₹1,950', payment: 'UPI',  status: 'Pending'    },
  { id: '#ORD-1091', customer: 'Vikram Singh', date: '10 Jul 2025', total: '₹7,800', payment: 'Card', status: 'Shipped'    },
  { id: '#ORD-1090', customer: 'Meera Joshi',  date: '10 Jul 2025', total: '₹3,200', payment: 'COD',  status: 'Cancelled'  },
];

const PRODUCTS = [
  { id: 1, name: 'Royal California Almonds', category: 'Almonds', price: '₹2,400', stock: 68,  rating: 4.8, status: 'Active'        },
  { id: 2, name: 'Silk Roasted Cashews',     category: 'Cashews', price: '₹1,900', stock: 22,  rating: 4.6, status: 'Active'        },
  { id: 3, name: 'Mountain Walnut Halves',   category: 'Walnuts', price: '₹2,700', stock: 14,  rating: 4.7, status: 'Low Stock'     },
  { id: 4, name: 'Persian Saffron 2g',       category: 'Spices',  price: '₹4,800', stock: 0,   rating: 4.9, status: 'Out of Stock'  },
  { id: 5, name: 'Medjool Dates 500g',       category: 'Dates',   price: '₹1,600', stock: 110, rating: 4.5, status: 'Active'        },
];

const USERS = [
  { name: 'Zara Khan',   email: 'zara@example.com',  joined: 'Nov 2023', orders: 21, spent: '₹89,200', tier: 'Platinum' },
  { name: 'Aria Mehta',  email: 'aria@example.com',  joined: 'Jan 2024', orders: 16, spent: '₹61,800', tier: 'Gold'     },
  { name: 'Riya Joshi',  email: 'riya@example.com',  joined: 'Feb 2024', orders: 12, spent: '₹44,500', tier: 'Gold'     },
  { name: 'Kabir Rao',   email: 'kabir@example.com', joined: 'Mar 2024', orders: 8,  spent: '₹28,400', tier: 'Silver'   },
  { name: 'Dev Sharma',  email: 'dev@example.com',   joined: 'May 2025', orders: 3,  spent: '₹8,700',  tier: 'Bronze'   },
];

const INVENTORY_ALERTS = [
  { item: 'Persian Saffron 2g',       reason: 'Out of stock — replenish immediately',     severity: 'High',   stock: 0  },
  { item: 'Pistachio Hearts 350g',    reason: 'Stock below reorder threshold (8 units)',  severity: 'High',   stock: 8  },
  { item: 'Dates Premium Jar 400g',   reason: 'Batch expiry in 15 days',                  severity: 'Medium', stock: 34 },
  { item: 'Walnut Halves 450g',       reason: 'Supplier delay warning — ETA 5 days',      severity: 'Low',    stock: 14 },
];

const ACTIVITY_FEED = [
  { time: '2 min ago',  text: 'Order #ORD-1095 status → Processing',  type: 'order'   },
  { time: '18 min ago', text: 'New customer Riya Joshi registered',    type: 'user'    },
  { time: '34 min ago', text: '"Persian Saffron 2g" stock set to 0',   type: 'product' },
  { time: '1 hr ago',   text: 'Order #ORD-1094 packed for dispatch',   type: 'order'   },
  { time: '2 hr ago',   text: 'Inventory alert: Pistachio low stock',  type: 'alert'   },
  { time: '3 hr ago',   text: 'Coupon GOLD20 created (20% off)',        type: 'coupon'  },
];

// ── Style maps ───────────────────────────────────────────────────────────────

const STATUS_CLS = {
  Pending:         'bg-amber-50   border-amber-200  text-amber-700',
  Processing:      'bg-blue-50    border-blue-200   text-blue-700',
  Packed:          'bg-indigo-50  border-indigo-200 text-indigo-700',
  Shipped:         'bg-purple-50  border-purple-200 text-purple-700',
  Delivered:       'bg-emerald-50 border-emerald-200 text-emerald-700',
  Cancelled:       'bg-red-50     border-red-200    text-red-700',
  Active:          'bg-emerald-50 border-emerald-200 text-emerald-700',
  'Low Stock':     'bg-amber-50   border-amber-200  text-amber-700',
  'Out of Stock':  'bg-red-50     border-red-200    text-red-700',
  Platinum:        'bg-slate-100  border-slate-300  text-slate-700',
  Gold:            'bg-yellow-50  border-yellow-300 text-yellow-700',
  Silver:          'bg-stone-100  border-stone-300  text-stone-600',
  Bronze:          'bg-orange-50  border-orange-200 text-orange-700',
};

const SEVERITY_CLS = {
  High:   'bg-red-50   border-red-200   text-red-700   ring-1 ring-red-100',
  Medium: 'bg-amber-50 border-amber-200 text-amber-700 ring-1 ring-amber-100',
  Low:    'bg-green-50 border-green-200 text-green-700 ring-1 ring-green-100',
};

const ACTIVITY_ICON = { order: '📦', user: '👤', product: '🌰', alert: '⚠️', coupon: '🏷️' };

// ── Sub-components ───────────────────────────────────────────────────────────

function Badge({ label }) {
  const cls = STATUS_CLS[label] ?? 'bg-stone-50 border-stone-200 text-stone-700';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

function Avatar({ name }) {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-800 ring-2 ring-brand-50">
      {initials}
    </span>
  );
}

function StockBar({ stock }) {
  const pct = Math.min((stock / 120) * 100, 100);
  const color = stock === 0 ? 'bg-red-400' : stock < 20 ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-stone-100">
        <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs text-stone-500">{stock}</span>
    </div>
  );
}

function SectionCard({ title, action, children }) {
  return (
    <motion.section
      variants={fadeUp}
      className="rounded-[24px] border border-white/80 bg-white/90 p-4 shadow-premium sm:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-brand-900 sm:text-2xl">{title}</h2>
        {action && (
          <button className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100 active:scale-95">
            {action}
          </button>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminDashboard() {
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [editingOrder, setEditingOrder] = useState(null);

  function handleStatusChange(orderId, newStatus) {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    setEditingOrder(null);
  }

  return (
    <motion.div
      className="space-y-5 pb-24 sm:space-y-6"
      variants={staggerContainer}
      initial="hidden"
      animate="show"
    >
      {/* ── Header ── */}
      <motion.header variants={fadeUp} className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-700">Admin Console</p>
        <h1 className="text-3xl font-semibold text-brand-900 sm:text-4xl">Dashboard</h1>
        <p className="text-sm text-stone-400">NutriGold — live overview</p>
      </motion.header>

      {/* ── KPI Cards ── */}
      <motion.div
        variants={staggerContainer}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6"
      >
        {kpis.map(kpi => (
          <motion.article
            key={kpi.label}
            variants={fadeUp}
            whileHover={{ y: -3, scale: 1.015 }}
            className="rounded-[20px] border border-brand-100 bg-gradient-to-br from-white to-brand-50 p-4 shadow-premium"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-600">{kpi.label}</p>
            <p className="mt-2 truncate text-xl font-bold text-brand-900 sm:text-2xl">{kpi.value}</p>
            <p className={`mt-1 text-xs font-semibold ${kpi.up ? 'text-emerald-600' : 'text-red-500'}`}>
              {kpi.up ? '▲' : '▼'} {kpi.trend}
            </p>
          </motion.article>
        ))}
      </motion.div>

      {/* ── Orders Table + Activity Feed ── */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_0.6fr]">
        <SectionCard title="Recent Orders" action="View All">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                  <th className="pb-3 pr-4">Order ID</th>
                  <th className="pb-3 pr-4">Customer</th>
                  <th className="pb-3 pr-4">Date</th>
                  <th className="pb-3 pr-4">Total</th>
                  <th className="pb-3 pr-4">Payment</th>
                  <th className="pb-3 pr-4">Status</th>
                  <th className="pb-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {orders.map(order => (
                  <tr key={order.id} className="border-b border-brand-50 last:border-0">
                    <td className="py-3 pr-4 font-bold text-brand-900">{order.id}</td>
                    <td className="py-3 pr-4 text-stone-700">{order.customer}</td>
                    <td className="py-3 pr-4 text-xs text-stone-400">{order.date}</td>
                    <td className="py-3 pr-4 font-semibold text-stone-800">{order.total}</td>
                    <td className="py-3 pr-4 text-stone-500">{order.payment}</td>
                    <td className="py-3 pr-4">
                      {editingOrder === order.id ? (
                        <select
                          autoFocus
                          defaultValue={order.status}
                          onChange={e => handleStatusChange(order.id, e.target.value)}
                          onBlur={() => setEditingOrder(null)}
                          className="rounded-lg border border-brand-200 bg-white px-2 py-1 text-xs text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-300"
                        >
                          {ORDER_STATUSES.map(s => <option key={s}>{s}</option>)}
                        </select>
                      ) : (
                        <Badge label={order.status} />
                      )}
                    </td>
                    <td className="py-3">
                      <button
                        onClick={() => setEditingOrder(order.id)}
                        className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50 active:scale-95"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Status Updates">
          <ol className="space-y-3.5">
            {ACTIVITY_FEED.map((item, i) => (
              <li key={i} className="flex gap-3">
                <span className="mt-0.5 text-base leading-none" aria-hidden="true">
                  {ACTIVITY_ICON[item.type]}
                </span>
                <div className="min-w-0">
                  <p className="text-sm text-stone-800">{item.text}</p>
                  <p className="mt-0.5 text-xs text-stone-400">{item.time}</p>
                </div>
              </li>
            ))}
          </ol>
        </SectionCard>
      </div>

      {/* ── Products Table + Inventory Alerts ── */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_0.7fr]">
        <SectionCard title="Product Inventory" action="+ Add Product">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                  <th className="pb-3 pr-4">Product</th>
                  <th className="pb-3 pr-4">Category</th>
                  <th className="pb-3 pr-4">Price</th>
                  <th className="pb-3 pr-4">Stock</th>
                  <th className="pb-3 pr-4">Rating</th>
                  <th className="pb-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {PRODUCTS.map(p => (
                  <tr key={p.id} className="border-b border-brand-50 last:border-0">
                    <td className="py-3 pr-4 font-semibold text-brand-900">{p.name}</td>
                    <td className="py-3 pr-4 text-stone-500">{p.category}</td>
                    <td className="py-3 pr-4 font-semibold text-stone-800">{p.price}</td>
                    <td className="py-3 pr-4"><StockBar stock={p.stock} /></td>
                    <td className="py-3 pr-4">
                      <span className="text-xs font-semibold text-amber-600">★ {p.rating}</span>
                    </td>
                    <td className="py-3"><Badge label={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard title="Inventory Alerts">
          <div className="space-y-3">
            {INVENTORY_ALERTS.map(alert => (
              <article
                key={alert.item}
                className={`rounded-2xl border p-3 ${SEVERITY_CLS[alert.severity]}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">{alert.item}</p>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${SEVERITY_CLS[alert.severity]}`}>
                    {alert.severity}
                  </span>
                </div>
                <p className="mt-1 text-xs opacity-75">{alert.reason}</p>
              </article>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* ── Users Table ── */}
      <SectionCard title="Customer Accounts" action="Export CSV">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="border-b border-brand-100 text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                <th className="pb-3 pr-4">Customer</th>
                <th className="pb-3 pr-4">Email</th>
                <th className="pb-3 pr-4">Joined</th>
                <th className="pb-3 pr-4">Orders</th>
                <th className="pb-3 pr-4">Total Spent</th>
                <th className="pb-3">Tier</th>
              </tr>
            </thead>
            <tbody>
              {USERS.map(u => (
                <tr key={u.email} className="border-b border-brand-50 last:border-0">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.name} />
                      <span className="font-semibold text-brand-900">{u.name}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-4 text-stone-400">{u.email}</td>
                  <td className="py-3 pr-4 text-xs text-stone-400">{u.joined}</td>
                  <td className="py-3 pr-4 font-semibold text-stone-800">{u.orders}</td>
                  <td className="py-3 pr-4 font-semibold text-stone-800">{u.spent}</td>
                  <td className="py-3"><Badge label={u.tier} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </motion.div>
  );
}
