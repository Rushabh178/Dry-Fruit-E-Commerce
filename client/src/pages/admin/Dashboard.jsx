import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { SkeletonRow } from '../../components/loaders/SkeletonCard.jsx';
import { fadeUp, staggerContainer } from '../../components/motion/animations.js';
import {
  createCoupon,
  deleteCoupon,
  getAdminCoupons,
  updateCoupon
} from '../../services/coupons/couponApi.js';
import {
  exportAdminSalesReport,
  getAdminDashboardMetrics,
  getAdminInventoryAlerts,
  getAdminPaymentReconciliation
} from '../../services/admin/adminDashboardApi.js';
import { listAdminProducts, updateAdminProduct } from '../../services/products/adminProductsApi.js';

// ── Static demo data ────────────────────────────────────────────────────────

const ORDER_STATUSES = ['Pending', 'Processing', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];

const INITIAL_ORDERS = [
  { id: '#ORD-1095', customer: 'Aarav Patel',  date: '12 Jul 2025', total: '₹6,200', payment: 'Card', status: 'Processing' },
  { id: '#ORD-1094', customer: 'Nisha Rao',    date: '12 Jul 2025', total: '₹4,500', payment: 'UPI',  status: 'Packed'     },
  { id: '#ORD-1093', customer: 'Rohan Shah',   date: '11 Jul 2025', total: '₹8,900', payment: 'Card', status: 'Delivered'  },
  { id: '#ORD-1092', customer: 'Priya Menon',  date: '11 Jul 2025', total: '₹1,950', payment: 'UPI',  status: 'Pending'    },
  { id: '#ORD-1091', customer: 'Vikram Singh', date: '10 Jul 2025', total: '₹7,800', payment: 'Card', status: 'Shipped'    },
  { id: '#ORD-1090', customer: 'Meera Joshi',  date: '10 Jul 2025', total: '₹3,200', payment: 'COD',  status: 'Cancelled'  },
];

const USERS = [
  { name: 'Zara Khan',   email: 'zara@example.com',  joined: 'Nov 2023', orders: 21, spent: '₹89,200', tier: 'Platinum' },
  { name: 'Aria Mehta',  email: 'aria@example.com',  joined: 'Jan 2024', orders: 16, spent: '₹61,800', tier: 'Gold'     },
  { name: 'Riya Joshi',  email: 'riya@example.com',  joined: 'Feb 2024', orders: 12, spent: '₹44,500', tier: 'Gold'     },
  { name: 'Kabir Rao',   email: 'kabir@example.com', joined: 'Mar 2024', orders: 8,  spent: '₹28,400', tier: 'Silver'   },
  { name: 'Dev Sharma',  email: 'dev@example.com',   joined: 'May 2025', orders: 3,  spent: '₹8,700',  tier: 'Bronze'   },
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

const INITIAL_COUPON_FORM = {
  code: '',
  discountType: 'percentage',
  value: '',
  minOrderValue: '',
  usageLimit: '',
  expiryDate: ''
};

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

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? `₹${amount.toLocaleString('en-IN')}` : '₹0';
}

function formatSignedCurrency(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return '₹0';
  }

  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN')}`;
}

function getProductStatus(product) {
  if (Number(product.stock) < 1) return 'Out of Stock';
  if (Number(product.stock) < 20) return 'Low Stock';
  return 'Active';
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
  const [products, setProducts] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [inventoryAlerts, setInventoryAlerts] = useState([]);
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [inventoryError, setInventoryError] = useState('');
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [editingProductId, setEditingProductId] = useState('');
  const [productDraft, setProductDraft] = useState({
    price: '',
    stock: '',
    category: '',
    offer: ''
  });
  const [productSavingId, setProductSavingId] = useState('');
  const [coupons, setCoupons] = useState([]);
  const [couponForm, setCouponForm] = useState(INITIAL_COUPON_FORM);
  const [couponError, setCouponError] = useState('');
  const [couponsLoading, setCouponsLoading] = useState(true);
  const [couponsSaving, setCouponsSaving] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState('');
  const [paymentReconciliation, setPaymentReconciliation] = useState(null);
  const [reconciliationLoading, setReconciliationLoading] = useState(true);
  const [reconciliationError, setReconciliationError] = useState('');
  const [reportExporting, setReportExporting] = useState('');
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    let mounted = true;

    listAdminProducts()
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

  useEffect(() => {
    let mounted = true;

    getAdminPaymentReconciliation()
      .then((data) => {
        if (!mounted) return;
        setPaymentReconciliation(data || null);
      })
      .catch(() => {
        if (!mounted) return;
        setReconciliationError('Unable to load payment reconciliation.');
        setPaymentReconciliation(null);
      })
      .finally(() => {
        if (!mounted) return;
        setReconciliationLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    getAdminCoupons()
      .then((rows) => {
        if (!mounted) return;
        setCoupons(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!mounted) return;
        setCouponError('Unable to load coupons.');
        setCoupons([]);
      })
      .finally(() => {
        if (!mounted) return;
        setCouponsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    Promise.all([getAdminDashboardMetrics(), getAdminInventoryAlerts()])
      .then(([metrics, alerts]) => {
        if (!mounted) return;
        setDashboardMetrics(metrics);
        setInventoryAlerts(Array.isArray(alerts) ? alerts : []);
      })
      .catch(() => {
        if (!mounted) return;
        setDashboardError('Unable to load live analytics.');
        setInventoryError('Unable to load inventory alerts.');
        setDashboardMetrics(null);
        setInventoryAlerts([]);
      })
      .finally(() => {
        if (!mounted) return;
        setDashboardLoading(false);
        setInventoryLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const kpis = [
    {
      label: 'Total Revenue',
      value: formatCurrency(dashboardMetrics?.totalRevenue),
      trend: 'All-time captured',
      up: true
    },
    {
      label: 'Monthly Revenue',
      value: formatCurrency(dashboardMetrics?.monthlyRevenue),
      trend: 'Current month',
      up: true
    },
    {
      label: 'Profit/Loss',
      value: formatSignedCurrency(dashboardMetrics?.profitLoss),
      trend: 'Vs previous month',
      up: Number(dashboardMetrics?.profitLoss || 0) >= 0
    },
    {
      label: 'Order Count',
      value: String(dashboardMetrics?.orderCount || 0),
      trend: 'Total orders',
      up: true
    },
    {
      label: 'Low Stock Products',
      value: String(dashboardMetrics?.lowStockProducts || 0),
      trend: `<= 20 units`,
      up: false
    },
    {
      label: 'Users Count',
      value: String(dashboardMetrics?.usersCount || 0),
      trend: 'Active customers',
      up: true
    },
    {
      label: 'Coupons',
      value: String(dashboardMetrics?.couponsCount || 0),
      trend: 'Currently active',
      up: true
    }
  ];

  function handleStatusChange(orderId, newStatus) {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    setEditingOrder(null);
  }

  function startProductEdit(product) {
    setEditingProductId(String(product._id));
    setProductDraft({
      price: String(product.price ?? ''),
      stock: String(product.stock ?? ''),
      category: product.category || '',
      offer: String(product.discount ?? 0)
    });
  }

  function cancelProductEdit() {
    setEditingProductId('');
    setProductDraft({
      price: '',
      stock: '',
      category: '',
      offer: ''
    });
  }

  function setProductField(field, value) {
    setProductDraft((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function saveProductEdit(productId) {
    setProductSavingId(String(productId));
    setProductsError('');

    try {
      const formData = new FormData();
      formData.append('price', String(productDraft.price).trim());
      formData.append('stock', String(productDraft.stock).trim());
      formData.append('category', String(productDraft.category).trim());
      formData.append('discount', String(productDraft.offer).trim());

      const updated = await updateAdminProduct(productId, formData);

      setProducts((current) =>
        current.map((row) => (String(row._id) === String(productId) ? updated : row))
      );
      cancelProductEdit();
    } catch (error) {
      setProductsError(error?.response?.data?.message || 'Unable to update product fields.');
    } finally {
      setProductSavingId('');
    }
  }

  function resetCouponForm() {
    setCouponForm(INITIAL_COUPON_FORM);
    setEditingCouponId('');
  }

  function populateCouponForm(coupon) {
    const expiry = new Date(coupon.expiryDate);
    const isoDate = Number.isNaN(expiry.getTime()) ? '' : expiry.toISOString().slice(0, 10);

    setCouponForm({
      code: coupon.code || '',
      discountType: coupon.discountType || 'percentage',
      value: String(coupon.value ?? ''),
      minOrderValue: String(coupon.minOrderValue ?? ''),
      usageLimit: String(coupon.usageLimit ?? ''),
      expiryDate: isoDate
    });
    setEditingCouponId(coupon._id);
    setCouponError('');
  }

  function onCouponFieldChange(field, value) {
    setCouponForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function refreshCoupons() {
    const rows = await getAdminCoupons();
    setCoupons(Array.isArray(rows) ? rows : []);
  }

  async function handleCouponSubmit(event) {
    event.preventDefault();
    setCouponsSaving(true);
    setCouponError('');

    try {
      const payload = {
        code: couponForm.code.trim().toUpperCase(),
        discountType: couponForm.discountType,
        value: Number(couponForm.value),
        minOrderValue: Number(couponForm.minOrderValue),
        usageLimit: Number(couponForm.usageLimit),
        expiryDate: couponForm.expiryDate
      };

      if (editingCouponId) {
        await updateCoupon(editingCouponId, payload);
      } else {
        await createCoupon(payload);
      }

      await refreshCoupons();
      resetCouponForm();
    } catch (error) {
      setCouponError(error?.response?.data?.message || 'Unable to save coupon.');
    } finally {
      setCouponsSaving(false);
    }
  }

  async function handleCouponDelete(couponId) {
    setCouponError('');
    try {
      await deleteCoupon(couponId);
      await refreshCoupons();

      if (editingCouponId === couponId) {
        resetCouponForm();
      }
    } catch (error) {
      setCouponError(error?.response?.data?.message || 'Unable to delete coupon.');
    }
  }

  async function handleExportSalesReport(format) {
    setReportError('');
    setReportExporting(format);

    try {
      const { blob, fileName } = await exportAdminSalesReport(format);
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
    } catch (_error) {
      setReportError('Unable to export sales report.');
    } finally {
      setReportExporting('');
    }
  }

  const hasCriticalInventoryWarning = Boolean(dashboardMetrics?.hasCriticalInventoryWarning);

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
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7"
      >
        {dashboardLoading
          ? Array.from({ length: 7 }).map((_, index) => (
            <motion.article
              key={`kpi-loading-${index}`}
              variants={fadeUp}
              className="rounded-[20px] border border-brand-100 bg-gradient-to-br from-white to-brand-50 p-4 shadow-premium"
            >
              <div className="h-3 w-2/3 animate-pulse rounded bg-brand-100" />
              <div className="mt-3 h-7 w-1/2 animate-pulse rounded bg-brand-100" />
              <div className="mt-2 h-3 w-3/4 animate-pulse rounded bg-brand-100" />
            </motion.article>
          ))
          : kpis.map(kpi => (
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
      {dashboardError ? <p className="text-sm text-rose-700">{dashboardError}</p> : null}

      {hasCriticalInventoryWarning ? (
        <motion.div
          variants={fadeUp}
          className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          Critical inventory warning: at least one product stock is at or below 5 units.
        </motion.div>
      ) : null}

      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_auto]">
        <SectionCard title="Payment Reconciliation">
          {reconciliationLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={`reconciliation-loading-${index}`} className="h-20 animate-pulse rounded-2xl bg-brand-50" />
              ))}
            </div>
          ) : paymentReconciliation ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <article className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-emerald-700">Paid</p>
                <p className="mt-1 text-xl font-bold text-emerald-900">{paymentReconciliation.paid?.count || 0}</p>
                <p className="mt-1 text-xs text-emerald-700">Amount: {formatCurrency(paymentReconciliation.paid?.amount || 0)}</p>
              </article>
              <article className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-amber-700">Pending</p>
                <p className="mt-1 text-xl font-bold text-amber-900">{paymentReconciliation.pending?.count || 0}</p>
                <p className="mt-1 text-xs text-amber-700">Awaiting capture/confirmation</p>
              </article>
              <article className="rounded-2xl border border-rose-200 bg-rose-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-rose-700">Failed</p>
                <p className="mt-1 text-xl font-bold text-rose-900">{paymentReconciliation.failed?.count || 0}</p>
                <p className="mt-1 text-xs text-rose-700">Failed or expired attempts</p>
              </article>
            </div>
          ) : (
            <p className="text-sm text-stone-600">No reconciliation snapshot available.</p>
          )}

          {reconciliationError ? <p className="mt-3 text-sm text-rose-700">{reconciliationError}</p> : null}
        </SectionCard>

        <SectionCard title="Sales Export">
          <div className="flex flex-col gap-2 sm:flex-row xl:flex-col">
            <button
              type="button"
              onClick={() => handleExportSalesReport('csv')}
              disabled={Boolean(reportExporting)}
              className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-70"
            >
              {reportExporting === 'csv' ? 'Exporting CSV...' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={() => handleExportSalesReport('excel')}
              disabled={Boolean(reportExporting)}
              className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-70"
            >
              {reportExporting === 'excel' ? 'Exporting Excel...' : 'Export Excel'}
            </button>
          </div>
          {reportError ? <p className="mt-3 text-sm text-rose-700">{reportError}</p> : null}
        </SectionCard>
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
                  <th className="pb-3 pr-4">Offer</th>
                  <th className="pb-3 pr-4">Rating</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {productsLoading
                  ? Array.from({ length: 5 }).map((_, index) => <SkeletonRow key={`admin-product-${index}`} cols={8} />)
                  : products.map(p => (
                  <tr key={p._id || p.name} className="border-b border-brand-50 last:border-0">
                    <td className="py-3 pr-4 font-semibold text-brand-900">{p.name}</td>
                    <td className="py-3 pr-4 text-stone-500">
                      {editingProductId === String(p._id) ? (
                        <input
                          value={productDraft.category}
                          onChange={(event) => setProductField('category', event.target.value)}
                          className="h-9 w-28 rounded-lg border border-brand-200 bg-white px-2 text-xs text-brand-900 outline-none focus:border-brand-400"
                        />
                      ) : (
                        p.category
                      )}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-stone-800">
                      {editingProductId === String(p._id) ? (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={productDraft.price}
                          onChange={(event) => setProductField('price', event.target.value)}
                          className="h-9 w-24 rounded-lg border border-brand-200 bg-white px-2 text-xs text-brand-900 outline-none focus:border-brand-400"
                        />
                      ) : (
                        formatCurrency(p.price)
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {editingProductId === String(p._id) ? (
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={productDraft.stock}
                          onChange={(event) => setProductField('stock', event.target.value)}
                          className="h-9 w-20 rounded-lg border border-brand-200 bg-white px-2 text-xs text-brand-900 outline-none focus:border-brand-400"
                        />
                      ) : (
                        <StockBar stock={p.stock} />
                      )}
                    </td>
                    <td className="py-3 pr-4 text-stone-700">
                      {editingProductId === String(p._id) ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={productDraft.offer}
                          onChange={(event) => setProductField('offer', event.target.value)}
                          className="h-9 w-20 rounded-lg border border-brand-200 bg-white px-2 text-xs text-brand-900 outline-none focus:border-brand-400"
                        />
                      ) : (
                        `${Number(p.discount || 0)}%`
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="text-xs font-semibold text-amber-600">★ {Number(p.rating || 0).toFixed(1)}</span>
                    </td>
                    <td className="py-3"><Badge label={getProductStatus(p)} /></td>
                    <td className="py-3">
                      {editingProductId === String(p._id) ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => saveProductEdit(p._id)}
                            disabled={productSavingId === String(p._id)}
                            className="rounded-lg border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-70"
                          >
                            {productSavingId === String(p._id) ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            onClick={cancelProductEdit}
                            className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startProductEdit(p)}
                          className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50"
                        >
                          Manage Price
                        </button>
                      )}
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
            {inventoryLoading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div key={`inventory-loading-${index}`} className="h-20 animate-pulse rounded-2xl bg-brand-50" />
              ))
            ) : inventoryAlerts.length > 0 ? (
              inventoryAlerts.map(alert => (
              <article
                key={alert.id || alert.item}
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
            ))
            ) : (
              <p className="rounded-2xl border border-brand-100 bg-brand-50/50 p-3 text-sm text-stone-600">
                No low-stock alerts right now.
              </p>
            )}
          </div>
          {inventoryError ? <p className="mt-3 text-sm text-rose-700">{inventoryError}</p> : null}
        </SectionCard>
      </div>

      {/* ── Coupon Management ── */}
      <SectionCard title="Coupon Management">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <form onSubmit={handleCouponSubmit} className="space-y-3 rounded-2xl border border-brand-100 bg-brand-50/50 p-4">
            <h3 className="text-sm font-semibold uppercase tracking-[0.1em] text-brand-700">
              {editingCouponId ? 'Edit Coupon' : 'Create Coupon'}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Code</span>
                <input
                  value={couponForm.code}
                  onChange={(event) => onCouponFieldChange('code', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                  placeholder="NUTRI20"
                  required
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Type</span>
                <select
                  value={couponForm.discountType}
                  onChange={(event) => onCouponFieldChange('discountType', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                >
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Value</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={couponForm.value}
                  onChange={(event) => onCouponFieldChange('value', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                  required
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Min Order Value</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={couponForm.minOrderValue}
                  onChange={(event) => onCouponFieldChange('minOrderValue', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                  required
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Usage Limit</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={couponForm.usageLimit}
                  onChange={(event) => onCouponFieldChange('usageLimit', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                  required
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-brand-700">Expiry</span>
                <input
                  type="date"
                  value={couponForm.expiryDate}
                  onChange={(event) => onCouponFieldChange('expiryDate', event.target.value)}
                  className="h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm text-brand-900 outline-none focus:border-brand-400"
                  required
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={couponsSaving}
                className="rounded-xl bg-brand-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-brand-900 disabled:opacity-70"
              >
                {couponsSaving ? 'Saving...' : editingCouponId ? 'Update Coupon' : 'Create Coupon'}
              </button>

              {editingCouponId ? (
                <button
                  type="button"
                  onClick={resetCouponForm}
                  className="rounded-xl border border-brand-200 bg-white px-4 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
                >
                  Cancel Edit
                </button>
              ) : null}
            </div>

            {couponError ? <p className="text-sm text-rose-700">{couponError}</p> : null}
          </form>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-brand-100 text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                  <th className="pb-3 pr-3">Code</th>
                  <th className="pb-3 pr-3">Type</th>
                  <th className="pb-3 pr-3">Value</th>
                  <th className="pb-3 pr-3">Expiry</th>
                  <th className="pb-3 pr-3">Usage</th>
                  <th className="pb-3 pr-3">Status</th>
                  <th className="pb-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {couponsLoading ? (
                  Array.from({ length: 4 }).map((_, index) => <SkeletonRow key={`coupon-loading-${index}`} cols={7} />)
                ) : coupons.length === 0 ? (
                  <tr>
                    <td className="py-4 text-sm text-stone-500" colSpan={7}>
                      No coupons found.
                    </td>
                  </tr>
                ) : (
                  coupons.map((coupon) => {
                    const usedCount = Number(coupon.usedCount ?? coupon.usedBy?.length ?? 0);
                    const usageLimit = Number(coupon.usageLimit || 0);
                    const remainingUses = Number(coupon.remainingUses ?? Math.max(0, usageLimit - usedCount));
                    const isExpired = Boolean(coupon.isExpired) || new Date(coupon.expiryDate).getTime() <= Date.now();
                    const isDepleted = Boolean(coupon.isDepleted) || remainingUses <= 0;

                    let status = 'Active';
                    if (isExpired) status = 'Expired';
                    else if (isDepleted) status = 'Depleted';

                    const valueLabel = coupon.discountType === 'percentage'
                      ? `${coupon.value}%`
                      : `₹${Number(coupon.value || 0).toLocaleString('en-IN')}`;

                    return (
                      <tr key={coupon._id} className="border-b border-brand-50 last:border-0">
                        <td className="py-3 pr-3 font-semibold text-brand-900">{coupon.code}</td>
                        <td className="py-3 pr-3 text-stone-600">{coupon.discountType}</td>
                        <td className="py-3 pr-3 text-stone-700">{valueLabel}</td>
                        <td className="py-3 pr-3 text-stone-700">
                          {new Date(coupon.expiryDate).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 pr-3 text-stone-700">
                          {usedCount}/{usageLimit}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge label={status} />
                        </td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => populateCouponForm(coupon)}
                              className="rounded-lg border border-brand-200 px-2.5 py-1 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCouponDelete(coupon._id)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </SectionCard>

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
