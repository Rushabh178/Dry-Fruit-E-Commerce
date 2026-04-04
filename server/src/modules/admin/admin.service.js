import Coupon from '../coupons/coupons.model.js';
import mongoose from 'mongoose';
import Order from '../orders/orders.model.js';
import Payment from '../payments/payments.model.js';
import Product from '../products/products.model.js';
import User from '../users/users.model.js';

const LOW_STOCK_THRESHOLD = 5;

function getMonthWindow(baseDate) {
  return {
    start: new Date(baseDate.getFullYear(), baseDate.getMonth(), 1),
    end: new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 1)
  };
}

function getRevenueFromFacetRows(rows) {
  return Number(rows?.[0]?.revenue || 0);
}

function toSeverity(stock) {
  const numericStock = Number(stock || 0);
  if (numericStock <= 0) {
    return 'High';
  }
  if (numericStock <= 10) {
    return 'Medium';
  }
  return 'Low';
}

function toAlertReason(stock) {
  const numericStock = Number(stock || 0);
  if (numericStock <= 0) {
    return 'Out of stock - replenish immediately.';
  }
  return `Stock is below threshold (${LOW_STOCK_THRESHOLD} units).`;
}

function sanitizeUser(userDoc) {
  return {
    id: String(userDoc._id),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt
  };
}

const adminService = {
  async getDashboard() {
    const now = new Date();
    const currentMonth = getMonthWindow(now);
    const previousMonth = getMonthWindow(new Date(now.getFullYear(), now.getMonth() - 1, 1));

    const [paymentMetrics, orderCount, lowStockProducts, usersCount, couponsCount] = await Promise.all([
      Payment.aggregate([
        { $match: { status: 'captured' } },
        {
          $facet: {
            total: [{ $group: { _id: null, revenue: { $sum: '$amount' } } }],
            monthly: [
              { $match: { createdAt: { $gte: currentMonth.start, $lt: currentMonth.end } } },
              { $group: { _id: null, revenue: { $sum: '$amount' } } }
            ],
            previousMonthly: [
              { $match: { createdAt: { $gte: previousMonth.start, $lt: previousMonth.end } } },
              { $group: { _id: null, revenue: { $sum: '$amount' } } }
            ]
          }
        }
      ]),
      Order.countDocuments(),
      Product.countDocuments({ stock: { $lte: LOW_STOCK_THRESHOLD } }),
      User.countDocuments({ role: 'user', isActive: true }),
      Coupon.countDocuments({ expiryDate: { $gt: now } })
    ]);

    const paymentFacet = paymentMetrics?.[0] || {};
    const totalRevenue = getRevenueFromFacetRows(paymentFacet.total);
    const monthlyRevenue = getRevenueFromFacetRows(paymentFacet.monthly);
    const previousMonthlyRevenue = getRevenueFromFacetRows(paymentFacet.previousMonthly);
    const profitLoss = monthlyRevenue - previousMonthlyRevenue;

    return {
      totalRevenue: Number(totalRevenue.toFixed(2)),
      monthlyRevenue: Number(monthlyRevenue.toFixed(2)),
      profitLoss: Number(profitLoss.toFixed(2)),
      orderCount,
      lowStockProducts,
      hasCriticalInventoryWarning: lowStockProducts > 0,
      usersCount,
      couponsCount
    };
  },

  async getInventoryAlerts() {
    const lowStockItems = await Product.find({ stock: { $lte: LOW_STOCK_THRESHOLD } })
      .sort({ stock: 1, updatedAt: -1 })
      .limit(12)
      .select('_id name stock updatedAt')
      .lean();

    return lowStockItems.map((product) => ({
      id: String(product._id),
      item: product.name,
      stock: product.stock,
      severity: toSeverity(product.stock),
      reason: toAlertReason(product.stock),
      updatedAt: product.updatedAt
    }));
  },

  async createAdmin(payload) {
    const name = String(payload.name || payload.fullName || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');

    if (!name || !email || !password) {
      const error = new Error('name, email, and password are required.');
      error.statusCode = 400;
      throw error;
    }

    const existing = await User.findOne({ email });
    if (existing) {
      if (existing.role === 'superadmin') {
        const error = new Error('Cannot modify a superadmin account through this endpoint.');
        error.statusCode = 409;
        throw error;
      }

      existing.name = name;
      existing.password = password;
      existing.role = 'admin';
      existing.isActive = true;
      await existing.save();

      return sanitizeUser(existing);
    }

    const created = await User.create({
      name,
      email,
      password,
      role: 'admin',
      isActive: true
    });

    return sanitizeUser(created);
  },

  async removeAdmin(userId) {
    if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) {
      const error = new Error('Invalid userId.');
      error.statusCode = 400;
      throw error;
    }

    const candidate = await User.findById(userId);

    if (!candidate) {
      const error = new Error('Admin user not found.');
      error.statusCode = 404;
      throw error;
    }

    if (candidate.role === 'superadmin') {
      const error = new Error('Superadmin cannot be removed through this endpoint.');
      error.statusCode = 403;
      throw error;
    }

    if (candidate.role !== 'admin') {
      const error = new Error('Target user is not an admin.');
      error.statusCode = 400;
      throw error;
    }

    candidate.role = 'user';
    await candidate.save();

    return sanitizeUser(candidate);
  },

  async getPaymentReconciliation() {
    const [paidCount, pendingCount, failedCount, paidAmount] = await Promise.all([
      Payment.countDocuments({ status: 'captured' }),
      Payment.countDocuments({ status: 'created' }),
      Payment.countDocuments({ status: { $in: ['failed', 'expired'] } }),
      Payment.aggregate([
        { $match: { status: 'captured' } },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ])
    ]);

    return {
      paid: {
        count: paidCount,
        amount: Number(paidAmount?.[0]?.total || 0)
      },
      pending: {
        count: pendingCount
      },
      failed: {
        count: failedCount
      }
    };
  },

  async exportSalesReport({ format = 'csv' } = {}) {
    const rows = await Payment.find({ status: 'captured' })
      .sort({ createdAt: -1 })
      .populate('orderId', 'orderStatus')
      .populate('userId', 'name email')
      .lean();

    const header = ['Payment ID', 'Order ID', 'User', 'Email', 'Amount', 'Currency', 'Coupon', 'Order Status', 'Paid At'];
    const csvLines = [header.join(',')];

    for (const row of rows) {
      const values = [
        row.razorpayPaymentId || '',
        row.razorpayOrderId || '',
        row.userId?.name || '',
        row.userId?.email || '',
        Number(row.amount || 0).toFixed(2),
        row.currency || 'INR',
        row.couponCode || '',
        row.orderId?.orderStatus || '',
        row.createdAt ? new Date(row.createdAt).toISOString() : ''
      ];

      const escaped = values.map((value) => `"${String(value).replace(/"/g, '""')}"`);
      csvLines.push(escaped.join(','));
    }

    const content = csvLines.join('\n');
    const normalizedFormat = String(format || 'csv').toLowerCase();
    const isExcel = normalizedFormat === 'excel' || normalizedFormat === 'xlsx';

    return {
      fileName: `sales-report-${new Date().toISOString().slice(0, 10)}.${isExcel ? 'xls' : 'csv'}`,
      mimeType: isExcel ? 'application/vnd.ms-excel; charset=utf-8' : 'text/csv; charset=utf-8',
      content
    };
  },

  async processRefund(paymentId, payload = {}) {
    if (!mongoose.Types.ObjectId.isValid(String(paymentId || ''))) {
      const error = new Error('Invalid paymentId.');
      error.statusCode = 400;
      throw error;
    }

    const action = String(payload.action || '').trim().toLowerCase();
    if (!['process', 'reject'].includes(action)) {
      const error = new Error('action must be one of: process, reject.');
      error.statusCode = 400;
      throw error;
    }

    const payment = await Payment.findById(paymentId);
    if (!payment) {
      const error = new Error('Payment not found.');
      error.statusCode = 404;
      throw error;
    }

    if (payment.refundStatus !== 'requested') {
      const error = new Error('Refund is not in requested state.');
      error.statusCode = 409;
      throw error;
    }

    payment.refundStatus = action === 'process' ? 'processed' : 'rejected';
    payment.refundProcessedAt = new Date();

    if (payload.reason !== undefined) {
      payment.refundReason = String(payload.reason || '').trim();
    }

    await payment.save();

    return {
      paymentId: String(payment._id),
      refundStatus: payment.refundStatus,
      refundProcessedAt: payment.refundProcessedAt,
      refundReason: payment.refundReason || ''
    };
  },

  /**
   * Force-reset the password of any non-superadmin user.
   * Only callable by a superadmin (enforced at the route layer).
   * The User model's pre-save hook re-hashes the plaintext before write.
   */
  async forceResetAdminPassword(targetUserId, newPassword) {
    if (!mongoose.Types.ObjectId.isValid(String(targetUserId || ''))) {
      const error = new Error('Invalid userId.');
      error.statusCode = 400;
      throw error;
    }

    const password = String(newPassword || '').trim();
    if (password.length < 8) {
      const error = new Error('New password must be at least 8 characters.');
      error.statusCode = 400;
      throw error;
    }

    const target = await User.findById(targetUserId);
    if (!target) {
      const error = new Error('User not found.');
      error.statusCode = 404;
      throw error;
    }

    if (target.role === 'superadmin') {
      const error = new Error('Superadmin password cannot be reset through this endpoint.');
      error.statusCode = 403;
      throw error;
    }

    // Assign plaintext — the pre-save hook hashes it before write.
    target.password = password;
    await target.save();

    return sanitizeUser(target);
  },

  // ─── Superadmin User Management ─────────────────────────────────────────

  /**
   * List all users (customers) with pagination.
   */
  async listUsers({ role, page = 1, limit = 50 } = {}) {
    const query = {};
    if (role && ['user', 'admin'].includes(role)) {
      query.role = role;
    }

    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      User.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
      User.countDocuments(query)
    ]);

    return {
      users: users.map(sanitizeUser),
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit))
    };
  },

  /**
   * Delete a customer (role: user). Cannot delete admins/superadmins via this endpoint.
   */
  async deleteCustomer(userId) {
    if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) {
      const error = new Error('Invalid userId.');
      error.statusCode = 400;
      throw error;
    }

    const target = await User.findById(userId);
    if (!target) {
      const error = new Error('User not found.');
      error.statusCode = 404;
      throw error;
    }

    if (target.role !== 'user') {
      const error = new Error('Only customer accounts can be deleted via this endpoint.');
      error.statusCode = 403;
      throw error;
    }

    await target.deleteOne();
    return { deleted: true, userId };
  },

  /**
   * Suspend or reactivate a user/admin (toggle isActive).
   */
  async setUserActive(userId, isActive) {
    if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) {
      const error = new Error('Invalid userId.');
      error.statusCode = 400;
      throw error;
    }

    const target = await User.findById(userId);
    if (!target) {
      const error = new Error('User not found.');
      error.statusCode = 404;
      throw error;
    }

    if (target.role === 'superadmin') {
      const error = new Error('Superadmin status cannot be changed.');
      error.statusCode = 403;
      throw error;
    }

    target.isActive = Boolean(isActive);
    await target.save();
    return sanitizeUser(target);
  }
};

export default adminService;
