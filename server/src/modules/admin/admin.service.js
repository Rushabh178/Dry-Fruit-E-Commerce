import Coupon from '../coupons/coupons.model.js';
import mongoose from 'mongoose';
import Order from '../orders/orders.model.js';
import Payment from '../payments/payments.model.js';
import Product from '../products/products.model.js';
import User from '../users/users.model.js';
import PermissionGroup from '../access/access.model.js';
import { roleForPermissions } from '../access/access.service.js';

// Same cut-off the Inventory page uses for "Low stock".
const LOW_STOCK_THRESHOLD = 10;
const LOW_STOCK_FILTER = {
  $or: [{ stock: { $lte: LOW_STOCK_THRESHOLD } }, { variants: { $elemMatch: { stock: { $lte: LOW_STOCK_THRESHOLD } } } }]
};
// Roles a superadmin can hand out from the Admins page.
const STAFF_ROLES = ['admin', 'inventory_manager', 'staff', 'delivery'];

function getMonthWindow(baseDate) {
  return {
    start: new Date(baseDate.getFullYear(), baseDate.getMonth(), 1),
    end: new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 1)
  };
}

/** Aggregation condition: createdAt falls inside a { start, end } window. */
function inWindow({ start, end }) {
  return { $and: [{ $gte: ['$createdAt', start] }, { $lt: ['$createdAt', end] }] };
}

function toSeverity(stock) {
  const numericStock = Number(stock || 0);
  if (numericStock <= 0) {
    return 'High';
  }
  if (numericStock <= 5) {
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
    _id: String(userDoc._id),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    groupId: userDoc.groupId ? String(userDoc.groupId) : '',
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
      // One $group with conditional sums (instead of $facet) so it also runs on Amazon DocumentDB.
      Payment.aggregate([
        { $match: { status: 'captured' } },
        {
          $group: {
            _id: null,
            total: { $sum: '$amount' },
            monthly: { $sum: { $cond: [inWindow(currentMonth), '$amount', 0] } },
            previousMonthly: { $sum: { $cond: [inWindow(previousMonth), '$amount', 0] } }
          }
        }
      ]),
      Order.countDocuments(),
      Product.countDocuments(LOW_STOCK_FILTER),
      User.countDocuments({ role: 'user', isActive: true }),
      Coupon.countDocuments({ expiryDate: { $gt: now } })
    ]);

    const paymentRow = paymentMetrics?.[0] || {};
    const totalRevenue = Number(paymentRow.total || 0);
    const monthlyRevenue = Number(paymentRow.monthly || 0);
    const previousMonthlyRevenue = Number(paymentRow.previousMonthly || 0);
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

  /** One alert per low base stock and per low weight variant (e.g. "Gift Box — 1kg" at 0). */
  async getInventoryAlerts() {
    const products = await Product.find(LOW_STOCK_FILTER).select('_id name stock variants updatedAt').lean();

    const alerts = [];
    for (const product of products) {
      const push = (label, stock, key) =>
        alerts.push({
          id: `${product._id}${key}`,
          productId: String(product._id),
          item: label,
          stock: Number(stock || 0),
          severity: toSeverity(stock),
          reason: toAlertReason(stock),
          updatedAt: product.updatedAt
        });

      if (Number(product.stock || 0) <= LOW_STOCK_THRESHOLD) push(product.name, product.stock, '');
      for (const variant of product.variants || []) {
        if (Number(variant.stock || 0) <= LOW_STOCK_THRESHOLD) {
          push(`${product.name} — ${variant.weight}`, variant.stock, `:${variant.weight}`);
        }
      }
    }

    return alerts.sort((a, b) => a.stock - b.stock).slice(0, 20);
  },

  async createAdmin(payload) {
    const name = String(payload.name || payload.fullName || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const groupId = mongoose.Types.ObjectId.isValid(String(payload.groupId || '')) ? payload.groupId : null;
    // The permission group decides what the account is: delivery-only group → delivery app, otherwise console staff.
    let role = String(payload.role || 'staff').trim().toLowerCase();
    if (groupId) {
      const group = await PermissionGroup.findById(groupId).lean();
      if (!group) {
        const error = new Error('Permission group not found.');
        error.statusCode = 404;
        throw error;
      }
      role = roleForPermissions(group.permissions);
    }

    if (!name || !email || !password) {
      const error = new Error('name, email, and password are required.');
      error.statusCode = 400;
      throw error;
    }

    if (!STAFF_ROLES.includes(role)) {
      const error = new Error(`role must be one of: ${STAFF_ROLES.join(', ')}.`);
      error.statusCode = 400;
      throw error;
    }

    if (role === 'staff' && !groupId) {
      const error = new Error('Pick a permission group for staff accounts.');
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
      existing.role = role;
      existing.groupId = groupId;
      existing.isActive = true;
      await existing.save();

      return sanitizeUser(existing);
    }

    const created = await User.create({
      name,
      email,
      password,
      role,
      groupId,
      isActive: true
    });

    return sanitizeUser(created);
  },

  /** Edit a user's name, email, permission group (staff) and optionally set a new password. */
  async updateUser(userId, payload = {}) {
    const bad = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
    if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) throw bad('Invalid userId.');
    const target = await User.findById(userId);
    if (!target) throw bad('User not found.', 404);
    if (target.role === 'superadmin') throw bad('The super admin account cannot be edited here.', 403);

    if (payload.name !== undefined) {
      const name = String(payload.name).trim();
      if (!name) throw bad('Name is required.');
      target.name = name;
    }
    if (payload.email !== undefined) {
      const email = String(payload.email).trim().toLowerCase();
      if (!email) throw bad('Email is required.');
      if (email !== target.email && (await User.exists({ email, _id: { $ne: target._id } }))) {
        throw bad('Another account already uses this email.', 409);
      }
      target.email = email;
    }
    if (payload.groupId !== undefined && ['staff', 'inventory_manager', 'delivery'].includes(target.role)) {
      const group = mongoose.Types.ObjectId.isValid(String(payload.groupId || ''))
        ? await PermissionGroup.findById(payload.groupId).lean()
        : null;
      if (!group) throw bad('Pick a valid permission group.');
      target.groupId = group._id;
      target.role = roleForPermissions(group.permissions);
    }
    if (payload.password) {
      const password = String(payload.password).trim();
      if (password.length < 8) throw bad('Password must be at least 8 characters.');
      target.password = password;
    }
    await target.save();
    return sanitizeUser(target);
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

    if (!STAFF_ROLES.includes(candidate.role)) {
      const error = new Error('Target user is not a staff member.');
      error.statusCode = 400;
      throw error;
    }

    candidate.role = 'user';
    await candidate.save();

    return sanitizeUser(candidate);
  },

  async listDeliveryAgents() {
    const agents = await User.find({ role: 'delivery', isActive: true })
      .sort({ name: 1 })
      .select('name email')
      .lean();
    return agents.map((agent) => ({ id: String(agent._id), name: agent.name, email: agent.email }));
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

  /** Customers only (role "user"), newest first — for the Customers page and dashboard. */
  async listCustomers() {
    const users = await User.find({ role: 'user' }).sort({ createdAt: -1 }).limit(2000).lean();
    return users.map(sanitizeUser);
  },

  /** Block / unblock a customer account (customers only). */
  async setCustomerActive(userId, isActive) {
    if (!mongoose.Types.ObjectId.isValid(String(userId || ''))) {
      const error = new Error('Invalid userId.');
      error.statusCode = 400;
      throw error;
    }
    const target = await User.findById(userId);
    if (!target || target.role !== 'user') {
      const error = new Error('Customer not found.');
      error.statusCode = 404;
      throw error;
    }
    target.isActive = isActive === true || isActive === 'true';
    await target.save();
    return sanitizeUser(target);
  },

  /**
   * List all users (customers) with pagination.
   */
  async listUsers({ role, page = 1, limit = 50 } = {}) {
    const query = {};
    if (role === 'admin') {
      // The "Admins" tab lists every staff account (admins, inventory managers, delivery).
      query.role = { $in: STAFF_ROLES };
    } else if (role === 'user') {
      query.role = 'user';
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
