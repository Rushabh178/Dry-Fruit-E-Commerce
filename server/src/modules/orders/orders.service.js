import { randomInt, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import Order, { ORDER_STATUSES } from './orders.model.js';
import Payment from '../payments/payments.model.js';
import refundsService from '../payments/refunds.service.js';
import Product from '../products/products.model.js';
import { assertDeliverable } from '../service-area/service-area.service.js';
import User from '../users/users.model.js';
import { sendDeliveryOtpEmail, sendOrderStatusEmail } from '../../utils/emailService.js';
import { saveDeliveryProof } from '../../utils/deliveryProofStorage.js';
import invoiceService from '../accounting/invoices.service.js';

const ORDER_FLOW = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered'
];

const DISPATCH_WINDOW_MS = 10 * 60 * 1000;

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function assertObjectId(id, fieldName = 'id') {
  if (!mongoose.Types.ObjectId.isValid(String(id || ''))) {
    throw createError(`Invalid ${fieldName}.`, 400);
  }
}

function canTransition(currentStatus, nextStatus) {
  if (currentStatus === nextStatus) {
    return true;
  }

  if (currentStatus === 'Cancelled' || currentStatus === 'Delivered') {
    return false;
  }

  if (nextStatus === 'Cancelled') {
    return true;
  }

  const currentIndex = ORDER_FLOW.indexOf(currentStatus);
  const nextIndex = ORDER_FLOW.indexOf(nextStatus);

  return currentIndex !== -1 && nextIndex === currentIndex + 1;
}

function buildTimeline(order) {
  if (order.orderStatus === 'Cancelled') {
    return [
      ...ORDER_FLOW.map((status) => {
        const event = order.trackingHistory.find((item) => item.status === status);
        return {
          id: status.toLowerCase().replace(/\s+/g, '-'),
          label: status,
          at: event?.time || null,
          state: event ? 'done' : 'upcoming'
        };
      }),
      {
        id: 'cancelled',
        label: 'Cancelled',
        at: order.trackingHistory.find((item) => item.status === 'Cancelled')?.time || null,
        state: 'active'
      }
    ];
  }

  const activeIndex = ORDER_FLOW.indexOf(order.orderStatus);

  return ORDER_FLOW.map((status, index) => {
    const event = order.trackingHistory.find((item) => item.status === status);
    let state = 'upcoming';
    if (index < activeIndex) {
      state = 'done';
    } else if (index === activeIndex) {
      state = 'active';
    }

    return {
      id: status.toLowerCase().replace(/\s+/g, '-'),
      label: status,
      at: event?.time || null,
      state
    };
  });
}

function normalizeItems(payloadItems) {
  const items = Array.isArray(payloadItems) ? payloadItems : [];

  return items.map((item) => ({
    productId: item.productId,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice)
  }));
}

function normalizeShippingAddress(address) {
  const payload = address && typeof address === 'object' ? address : null;
  if (!payload) {
    throw createError('shippingAddress is required.', 400);
  }

  const normalized = {
    fullName: String(payload.fullName || '').trim(),
    phone: String(payload.phone || '').trim(),
    pincode: String(payload.pincode || '').trim(),
    city: String(payload.city || '').trim(),
    state: String(payload.state || '').trim(),
    street: String(payload.street || '').trim(),
    landmark: String(payload.landmark || '').trim(),
    type: String(payload.type || 'home').trim().toLowerCase()
  };

  if (normalized.type === 'work') {
    normalized.type = 'office';
  }

  for (const field of ['fullName', 'phone', 'pincode', 'city', 'state', 'street']) {
    if (!normalized[field]) {
      throw createError(`shippingAddress.${field} is required.`, 400);
    }
  }

  if (!['home', 'office', 'other'].includes(normalized.type)) {
    throw createError('shippingAddress.type must be one of home, office, or other.', 400);
  }

  return normalized;
}

// Store policy: a customer may cancel only until packing starts. After that there is no cancellation,
// refund or exchange (these are perishable food items).
export const CUSTOMER_CANCEL_STATUSES = ['Placed', 'Confirmed'];
const ANY_OPEN_STATUS = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Out for Delivery'];

export const CUSTOMER_CANCEL_REASONS = {
  changed_mind: 'Changed my mind',
  ordered_by_mistake: 'Ordered by mistake',
  better_price: 'Found a better price',
  delivery_slow: 'Delivery will take too long',
  other: 'Other'
};

export const DELIVERY_CANCEL_REASONS = {
  customer_unavailable: 'Customer not available at the address',
  wrong_address: 'Wrong or incomplete address',
  customer_refused: 'Customer refused to accept the order',
  unreachable: 'Customer not reachable by phone',
  other: 'Other'
};

function canCustomerCancel(order) {
  return CUSTOMER_CANCEL_STATUSES.includes(order.orderStatus);
}

/** Put reserved / sold stock back after a cancellation (base stock and the weight variant). */
async function returnStock(items, { wasPaid }) {
  for (const item of items) {
    const quantity = Number(item.quantity || 0);
    if (!quantity) continue;
    if (!wasPaid) {
      // Unpaid: only a reservation was held.
      await Product.findOneAndUpdate({ _id: item.productId, lockedStock: { $gte: quantity } }, { $inc: { lockedStock: -quantity } });
      continue;
    }
    if (item.variantId) {
      await Product.findOneAndUpdate(
        { _id: item.productId },
        { $inc: { stock: quantity, 'variants.$[variant].stock': quantity } },
        { arrayFilters: [{ 'variant._id': new mongoose.Types.ObjectId(String(item.variantId)) }] }
      );
    } else {
      await Product.findByIdAndUpdate(item.productId, { $inc: { stock: quantity } });
    }
  }
}

/**
 * The single place an order gets cancelled (customer, admin, delivery person).
 *  1. Claim the cancellation atomically — only one cancel can ever win, so stock is returned once and
 *     a refund is created once, even if two people press the button together.
 *  2. Return the stock.   3. Refund (auto) or open a refund request (for an admin to decide).
 */
async function cancelOrderCore(orderId, { by, reason = '', note = '', actorId = null, allowedStatuses, refund }) {
  const now = new Date();
  const before = await Order.findOneAndUpdate(
    { _id: orderId, orderStatus: { $in: allowedStatuses } },
    {
      $set: {
        orderStatus: 'Cancelled',
        paymentPending: false,
        stockReservedUntil: null,
        dispatch: { status: 'none' },
        deliveryOtp: '',
        deliveryOtpAttempts: 0,
        cancellation: { by, reason, note, at: now, actorId }
      },
      $push: { trackingHistory: { status: 'Cancelled', time: now } }
    },
    { new: false }
  );

  if (!before) {
    const existing = await Order.findById(orderId).select('orderStatus');
    if (!existing) throw createError('Order not found.', 404);
    if (existing.orderStatus === 'Cancelled') throw createError('This order is already cancelled.', 409);
    if (existing.orderStatus === 'Delivered') throw createError('A delivered order cannot be cancelled. There is no refund or exchange once an order is delivered.', 409);
    throw createError(
      by === 'customer'
        ? 'This order can no longer be cancelled — it is already being packed or shipped. There is no refund or exchange after packing.'
        : `An order that is ${existing.orderStatus} cannot be cancelled this way.`,
      409
    );
  }

  const wasPaid = !before.paymentPending;
  await returnStock(before.items || [], { wasPaid });

  let refundResult = { status: 'not_paid' };
  if (before.paymentPending) {
    await Payment.updateMany({ orderId: before._id, status: 'created' }, { $set: { status: 'failed', reservationExpiresAt: null } });
  } else if (refund === 'auto') {
    refundResult = await refundsService.autoRefund(before._id, { reason: reason || 'Order cancelled', source: by, actorId });
  } else if (refund === 'request') {
    const payment = await refundsService.requestForOrder(before._id, { reason: reason || 'Order cancelled', source: by });
    refundResult = { status: payment ? 'requested' : 'not_paid' };
  }

  try {
    const owner = await User.findById(before.userId).select('name email').lean();
    const fresh = await Order.findById(before._id);
    await sendOrderStatusEmail({
      to: owner?.email,
      customerName: owner?.name,
      order: fresh,
      previousStatus: before.orderStatus
    });
  } catch (_error) {
    // Cancellation stands even if the email cannot be sent.
  }

  return { before, refund: refundResult };
}

function isAdminViewer(viewer) {
  return ['admin', 'superadmin', 'inventory_manager', 'staff'].includes(String(viewer?.role || '').trim().toLowerCase());
}

const MAX_OTP_ATTEMPTS = 5;

function generateDeliveryOtp() {
  return String(randomInt(100000, 1000000));
}

function otpMatches(expected, provided) {
  const a = Buffer.from(String(expected || ''));
  const b = Buffer.from(String(provided || '').trim());
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

/** Moves an order forward through ORDER_FLOW up to `target`, recording each step. */
function advanceTo(order, target) {
  const targetIndex = ORDER_FLOW.indexOf(target);
  let currentIndex = ORDER_FLOW.indexOf(order.orderStatus);
  while (currentIndex !== -1 && currentIndex < targetIndex) {
    currentIndex += 1;
    order.orderStatus = ORDER_FLOW[currentIndex];
    order.trackingHistory.push({ status: ORDER_FLOW[currentIndex], time: new Date() });
  }
}

async function notifyStatusChange(order, previousStatus) {
  try {
    const owner = await User.findById(order.userId).select('name email').lean();
    await sendOrderStatusEmail({ to: owner?.email, customerName: owner?.name, order, previousStatus });
  } catch (_error) {
    // Never fail the operation because an email could not be sent.
  }
}

async function issueDeliveryOtp(order) {
  const otp = generateDeliveryOtp();
  order.deliveryOtp = otp;
  order.deliveryOtpAttempts = 0;
  return otp;
}

async function emailDeliveryOtp(order, otp) {
  try {
    const owner = await User.findById(order.userId).select('name email').lean();
    await sendDeliveryOtpEmail({ to: owner?.email, customerName: owner?.name, order, otp });
  } catch (_error) {
    // The customer can still see the code on the tracking page.
  }
}

function toDeliveryTask(order) {
  return {
    _id: order._id,
    orderStatus: order.orderStatus,
    total: order.total,
    currency: order.currency,
    createdAt: order.createdAt,
    assignedAt: order.assignedAt,
    shippingAddress: order.shippingAddress,
    customer: order.userId && typeof order.userId === 'object' ? { name: order.userId.name } : null,
    items: (order.items || []).map((item) => ({
      name: item.productId?.name || 'Product',
      image: item.productId?.image || '',
      variantWeight: item.variantWeight || '',
      quantity: item.quantity
    })),
    deliveryProof: order.deliveryProof?.photoUrl ? { deliveredAt: order.deliveryProof.deliveredAt } : null,
    cancellation: order.cancellation ? { reason: order.cancellation.reason, note: order.cancellation.note, by: order.cancellation.by, at: order.cancellation.at } : null
  };
}

function getExpectedDeliveryDate(order) {
  const deliveredEvent = order.trackingHistory.find((item) => item.status === 'Delivered');
  if (deliveredEvent?.time) {
    return deliveredEvent.time;
  }

  const baseDate = new Date(order.createdAt);

  if (order.orderStatus === 'Out for Delivery') {
    baseDate.setDate(baseDate.getDate() + 1);
    return baseDate;
  }

  if (order.orderStatus === 'Shipped') {
    baseDate.setDate(baseDate.getDate() + 2);
    return baseDate;
  }

  baseDate.setDate(baseDate.getDate() + 4);
  return baseDate;
}

function normalizePaymentStatus(paymentRecord, order) {
  if (paymentRecord?.status === 'captured') {
    return 'Paid';
  }

  if (paymentRecord?.status === 'failed') {
    return 'Payment Failed';
  }

  if (paymentRecord?.status === 'expired') {
    return 'Payment Expired';
  }

  if (order.paymentPending) {
    return 'Payment Pending';
  }

  return 'Unknown';
}

const ordersService = {
  async listByUser(userId) {
    assertObjectId(userId, 'userId');
    return Order.find({ userId }).sort({ createdAt: -1 }).lean();
  },

  async listForAdmin() {
    const orders = await Order.find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('userId', 'name email')
      .populate('assignedTo', 'name email')
      .lean();

    const orderIds = orders.map((o) => o._id);
    const payments = await Payment.find({ orderId: { $in: orderIds } })
      .select('orderId status razorpayOrderId razorpayPaymentId couponCode amount refundStatus refundAmount refundReason refundSource refundError refundRequestedAt refundProcessedAt')
      .lean();

    const paymentMap = new Map();
    for (const p of payments) {
      paymentMap.set(String(p.orderId), p);
    }

    return orders.map((order) => ({
      ...order,
      payment: paymentMap.get(String(order._id)) || null
    }));
  },

  async getById(orderId, viewer) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId).lean();
    if (!order) {
      throw createError('Order not found.', 404);
    }

    const isAdmin = isAdminViewer(viewer);
    if (!isAdmin && String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to access this order.', 403);
    }

    return order;
  },

  async create(payload, user) {
    if (!user?.userId) {
      throw createError('Authentication required.', 401);
    }

    const normalizedItems = normalizeItems(payload.items);
    const total = Number(payload.total);
    const shippingAddress = normalizeShippingAddress(payload.shippingAddress);
    await assertDeliverable(shippingAddress.pincode);

    const order = await Order.create({
      userId: user.userId,
      items: normalizedItems,
      subtotal: total,
      deliveryFee: 0,
      discount: 0,
      total,
      currency: String(payload.currency || 'INR').trim() || 'INR',
      shippingAddress,
      orderStatus: 'Placed',
      trackingHistory: [{ status: 'Placed', time: new Date() }]
    });

    return order.toObject();
  },

  async updateStatus(orderId, payload, actor) {
    assertObjectId(orderId, 'orderId');

    const nextStatus = String(payload.orderStatus || '').trim();
    if (!ORDER_STATUSES.includes(nextStatus)) {
      throw createError('Invalid orderStatus value.');
    }

    const actorRole = String(actor?.role || '').trim().toLowerCase();
    if (nextStatus === 'Delivered' && !['admin', 'superadmin'].includes(actorRole)) {
      throw createError('Orders are marked Delivered by the delivery person after OTP verification.', 403);
    }

    const order = await Order.findById(orderId);
    if (!order) {
      throw createError('Order not found.', 404);
    }

    const previousStatus = order.orderStatus;
    if (!canTransition(order.orderStatus, nextStatus)) {
      throw createError(`Invalid status transition from ${order.orderStatus} to ${nextStatus}.`);
    }

    if (order.orderStatus === nextStatus) {
      return order.toObject();
    }

    // Cancelling returns stock and refunds the customer — never just flip the status.
    if (nextStatus === 'Cancelled') {
      await this.cancelByStaff(orderId, actor, { reason: payload.reason, note: payload.note });
      const cancelled = await Order.findById(orderId).lean();
      return cancelled;
    }

    if (['Shipped', 'Out for Delivery'].includes(nextStatus) && !order.assignedTo) {
      throw createError('Choose a delivery person (or send it to all delivery staff) before shipping this order.', 409);
    }

    order.orderStatus = nextStatus;
    order.trackingHistory.push({ status: nextStatus, time: new Date() });
    let otp = '';
    if (nextStatus === 'Out for Delivery') {
      otp = await issueDeliveryOtp(order);
    }
    await order.save();

    if (otp) await emailDeliveryOtp(order, otp);
    else await notifyStatusChange(order, previousStatus);

    const result = order.toObject();
    delete result.deliveryOtp;
    delete result.deliveryOtpAttempts;
    return result;
  },

  // ─── Delivery workflow ─────────────────────────────────────────────────

  /** Inventory manager / admin hands an order over to a delivery person. */
  async assignDelivery(orderId, payload, actor) {
    assertObjectId(orderId, 'orderId');
    const agentId = String(payload?.agentId || '').trim();
    assertObjectId(agentId, 'agentId');

    const [order, agent] = await Promise.all([
      Order.findById(orderId),
      User.findById(agentId).select('name email role isActive')
    ]);

    if (!order) throw createError('Order not found.', 404);
    if (!agent || agent.role !== 'delivery' || !agent.isActive) {
      throw createError('Selected user is not an active delivery person.', 400);
    }
    if (order.paymentPending) throw createError('This order has not been paid yet.', 409);
    if (['Cancelled', 'Delivered'].includes(order.orderStatus)) {
      throw createError(`A ${order.orderStatus.toLowerCase()} order cannot be assigned.`, 409);
    }
    if (order.orderStatus === 'Out for Delivery') {
      throw createError('Delivery has already started; it can no longer be reassigned.', 409);
    }

    const previousStatus = order.orderStatus;
    order.assignedTo = agent._id;
    order.assignedBy = actor?.userId || null;
    order.assignedAt = new Date();
    order.dispatch = { status: 'none' };
    // Handing the items over to the delivery person means the order is shipped.
    advanceTo(order, 'Shipped');
    await order.save();

    if (order.orderStatus !== previousStatus) await notifyStatusChange(order, previousStatus);

    return {
      id: String(order._id),
      orderStatus: order.orderStatus,
      assignedTo: { _id: String(agent._id), name: agent.name, email: agent.email },
      assignedAt: order.assignedAt
    };
  },

  /** Offer an order to every delivery person; the first to accept gets it (10-minute window). */
  async broadcastDelivery(orderId) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId);
    if (!order) throw createError('Order not found.', 404);
    if (order.paymentPending) throw createError('This order has not been paid yet.', 409);
    if (['Cancelled', 'Delivered', 'Out for Delivery'].includes(order.orderStatus)) {
      throw createError(`A ${order.orderStatus.toLowerCase()} order cannot be dispatched.`, 409);
    }
    if (order.assignedTo) throw createError('This order already has a delivery person.', 409);

    const agents = await User.countDocuments({ role: 'delivery', isActive: true });
    if (agents === 0) throw createError('There are no active delivery people to notify.', 409);

    const now = new Date();
    order.dispatch = { status: 'open', openedAt: now, expiresAt: new Date(now.getTime() + DISPATCH_WINDOW_MS) };
    await order.save();
    return { id: String(order._id), dispatch: order.dispatch, notified: agents };
  },

  /** A delivery person claims an open order. Atomic, so only one person can win. */
  async acceptDelivery(orderId, agent) {
    assertObjectId(orderId, 'orderId');
    const now = new Date();
    const claimed = await Order.findOneAndUpdate(
      {
        _id: orderId,
        assignedTo: null,
        'dispatch.status': 'open',
        'dispatch.expiresAt': { $gt: now },
        orderStatus: { $nin: ['Cancelled', 'Delivered', 'Out for Delivery'] }
      },
      { $set: { assignedTo: agent.userId, assignedAt: now, 'dispatch.status': 'accepted' } },
      { new: true }
    );
    if (!claimed) {
      throw createError('Sorry, this order was already taken or the offer has expired.', 409);
    }

    const previousStatus = claimed.orderStatus;
    advanceTo(claimed, 'Shipped');
    await claimed.save();
    if (claimed.orderStatus !== previousStatus) await notifyStatusChange(claimed, previousStatus);
    return { id: String(claimed._id), orderStatus: claimed.orderStatus, assignedAt: claimed.assignedAt };
  },

  async listOpenDispatches() {
    const orders = await Order.find({
      assignedTo: null,
      'dispatch.status': 'open',
      'dispatch.expiresAt': { $gt: new Date() }
    })
      .sort({ 'dispatch.openedAt': 1 })
      .populate('items.productId', 'name image')
      .lean();
    return orders.map((o) => ({ ...toDeliveryTask(o), dispatchExpiresAt: o.dispatch.expiresAt }));
  },

  /** Unclaimed offers past their window become "escalated" so admin/inventory can assign by hand. */
  async sweepDispatches() {
    const expired = await Order.find({ 'dispatch.status': 'open', 'dispatch.expiresAt': { $lte: new Date() } });
    for (const order of expired) {
      if (order.assignedTo) continue;
      order.dispatch.status = 'escalated';
      await order.save();
    }
    return expired.length;
  },

  async listDeliveryTasks(agentUserId) {
    assertObjectId(agentUserId, 'userId');
    const [active, recent] = await Promise.all([
      Order.find({ assignedTo: agentUserId, orderStatus: { $in: ['Shipped', 'Out for Delivery'] } })
        .sort({ assignedAt: -1 })
        .populate('userId', 'name')
        .populate('items.productId', 'name image')
        .lean(),
      Order.find({ assignedTo: agentUserId, orderStatus: { $in: ['Delivered', 'Cancelled'] }, 'cancellation.by': { $ne: 'customer' } })
        .sort({ updatedAt: -1 })
        .limit(10)
        .populate('userId', 'name')
        .populate('items.productId', 'name image')
        .lean()
    ]);

    return { active: active.map(toDeliveryTask), completed: recent.map(toDeliveryTask) };
  },

  /** Delivery person picks the order up and leaves for the customer; customer gets the code. */
  async startDelivery(orderId, agent) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId).select('+deliveryOtp');
    if (!order) throw createError('Order not found.', 404);
    if (String(order.assignedTo || '') !== String(agent?.userId || '')) {
      throw createError('This order is not assigned to you.', 403);
    }
    if (order.orderStatus !== 'Shipped') {
      throw createError(
        order.orderStatus === 'Out for Delivery'
          ? 'Delivery has already started for this order.'
          : `Cannot start delivery for an order that is ${order.orderStatus}.`,
        409
      );
    }

    const previousStatus = order.orderStatus;
    advanceTo(order, 'Out for Delivery');
    const otp = await issueDeliveryOtp(order);
    await order.save();
    await emailDeliveryOtp(order, otp);

    return { id: String(order._id), orderStatus: order.orderStatus, previousStatus };
  },

  /** Delivery person submits the customer's code + a photo → order is Delivered. */
  async completeDelivery(orderId, agent, { otp }, file, baseUrl) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId).select('+deliveryOtp +deliveryOtpAttempts');
    if (!order) throw createError('Order not found.', 404);
    if (String(order.assignedTo || '') !== String(agent?.userId || '')) {
      throw createError('This order is not assigned to you.', 403);
    }
    if (order.orderStatus !== 'Out for Delivery') {
      throw createError('Start the delivery first before completing it.', 409);
    }
    if (!file?.buffer) throw createError('A delivery photo is required.', 400);
    if (!/^\d{6}$/.test(String(otp || '').trim())) {
      throw createError('Enter the 6-digit code the customer gave you.', 400);
    }
    if (Number(order.deliveryOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      throw createError('Too many wrong codes. Please contact the admin.', 429);
    }

    if (!otpMatches(order.deliveryOtp, otp)) {
      order.deliveryOtpAttempts = Number(order.deliveryOtpAttempts || 0) + 1;
      await order.save();
      const left = MAX_OTP_ATTEMPTS - order.deliveryOtpAttempts;
      throw createError(`Incorrect code. ${Math.max(left, 0)} attempt(s) left.`, 400);
    }

    const photoUrl = await saveDeliveryProof({
      buffer: file.buffer,
      mimetype: file.mimetype,
      orderId: String(order._id),
      baseUrl
    });

    const previousStatus = order.orderStatus;
    order.orderStatus = 'Delivered';
    order.trackingHistory.push({ status: 'Delivered', time: new Date() });
    order.deliveryProof = { photoUrl, deliveredAt: new Date(), deliveredBy: agent.userId };
    order.deliveryOtp = '';
    order.deliveryOtpAttempts = 0;
    await order.save();
    await notifyStatusChange(order, previousStatus);

    return { id: String(order._id), orderStatus: order.orderStatus, photoUrl };
  },

  /** Lightweight summary polled by the staff / delivery UI to show notifications. */
  async staffSummary(viewer) {
    const role = String(viewer?.role || '').trim().toLowerCase();

    if (role === 'delivery') {
      const [tasks, open] = await Promise.all([
        Order.find({ assignedTo: viewer.userId, orderStatus: 'Shipped' })
          .sort({ assignedAt: -1 })
          .select('_id total assignedAt shippingAddress.city shippingAddress.fullName')
          .lean(),
        Order.find({ assignedTo: null, 'dispatch.status': 'open', 'dispatch.expiresAt': { $gt: new Date() } })
          .sort({ 'dispatch.openedAt': 1 })
          .select('_id dispatch shippingAddress.city shippingAddress.fullName')
          .lean()
      ]);
      const where = (o) => `${o.shippingAddress?.fullName || 'Customer'} · ${o.shippingAddress?.city || ''}`;
      return {
        role,
        count: tasks.length + open.length,
        label: open.length ? 'Orders to deliver / available to accept' : 'New delivery tasks',
        items: [
          ...open.map((o) => ({
            id: String(o._id),
            shortId: String(o._id).slice(-8).toUpperCase(),
            at: o.dispatch.openedAt,
            title: `🆕 Available — ${where(o)}`
          })),
          ...tasks.map((o) => ({
            id: String(o._id),
            shortId: String(o._id).slice(-8).toUpperCase(),
            at: o.assignedAt,
            title: where(o)
          }))
        ].slice(0, 5)
      };
    }

    // Inventory manager / admin: paid orders that still need someone assigned.
    const filter = {
      paymentPending: { $ne: true },
      assignedTo: null,
      orderStatus: { $in: ['Placed', 'Confirmed', 'Packed'] }
    };
    const escalatedFilter = { assignedTo: null, 'dispatch.status': 'escalated', orderStatus: { $nin: ['Cancelled', 'Delivered'] } };
    const [count, latest, escalated] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter).sort({ createdAt: -1 }).limit(5).populate('userId', 'name').lean(),
      Order.find(escalatedFilter).sort({ 'dispatch.expiresAt': -1 }).limit(5).populate('userId', 'name').lean()
    ]);

    const line = (o) => `${o.userId?.name || 'Customer'} · ₹${Number(o.total || 0).toLocaleString('en-IN')}`;
    const escalatedIds = new Set(escalated.map((o) => String(o._id)));
    return {
      role,
      count,
      escalated: escalated.length,
      label: escalated.length ? 'Orders awaiting assignment (some not accepted in 10 min)' : 'New orders awaiting assignment',
      items: [
        ...escalated.map((o) => ({
          id: String(o._id),
          shortId: String(o._id).slice(-8).toUpperCase(),
          at: o.dispatch.expiresAt,
          title: `⏰ Nobody accepted — assign now · ${line(o)}`
        })),
        ...latest
          .filter((o) => !escalatedIds.has(String(o._id)))
          .map((o) => ({
            id: String(o._id),
            shortId: String(o._id).slice(-8).toUpperCase(),
            at: o.createdAt,
            title: line(o)
          }))
      ].slice(0, 5)
    };
  },

  async generateInvoice(orderId, viewer) {
    assertObjectId(orderId, 'orderId');

    const order = await Order.findById(orderId)
      .populate('items.productId', 'name')
      .lean();

    if (!order) {
      throw createError('Order not found.', 404);
    }

    const isAdmin = isAdminViewer(viewer);
    if (!isAdmin && String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to access this invoice.', 403);
    }

    // The invoice is issued once, numbered, stored in the finance folder, and the same file is served every time.
    const invoice = await invoiceService.issueInvoice(order._id);
    const file = await invoiceService.readInvoiceFile(invoice);
    return { content: file.buffer, fileName: file.fileName, mimeType: file.mimeType };
  },

  async getTracking(orderId, viewer) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId)
      .select('+deliveryOtp')
      .populate('items.productId', 'name image price category')
      .lean();

    if (!order) {
      throw createError('Order not found.', 404);
    }

    const isAdmin = isAdminViewer(viewer);
    if (!isAdmin && String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to access this order.', 403);
    }

    const paymentRecord = await Payment.findOne({ orderId: order._id }).sort({ createdAt: -1 }).lean();

    return {
      orderId: String(order._id),
      orderStatus: order.orderStatus,
      deliveryStatus: order.orderStatus,
      paymentStatus: normalizePaymentStatus(paymentRecord, order),
      financials: {
        subtotal: Number(order.subtotal || 0),
        deliveryFee: Number(order.deliveryFee || 0),
        discount: Number(order.discount || 0),
        total: Number(order.total || 0),
        tax: order.tax || null,
        currency: order.currency || paymentRecord?.currency || 'INR'
      },
      shippingAddress: order.shippingAddress,
      expectedDeliveryDate: getExpectedDeliveryDate(order),
      cancelAllowed: canCustomerCancel(order),
      cancellation: order.cancellation
        ? { by: order.cancellation.by, reason: order.cancellation.reason, note: order.cancellation.note, at: order.cancellation.at }
        : null,
      refund: refundsService.summarize(paymentRecord),
      policy: 'No refund or exchange once an order is packed or delivered. You can cancel for a full refund until packing starts.',
      // The delivery code is only ever shown to the customer who owns the order.
      deliveryOtp:
        order.orderStatus === 'Out for Delivery' && String(order.userId) === String(viewer?.userId || '')
          ? order.deliveryOtp || null
          : null,
      deliveryProofUrl: order.deliveryProof?.photoUrl || null,
      items: order.items.map((item) => ({
        productId: item.productId?._id || item.productId,
        name: item.productId?.name || 'Product',
        image: item.productId?.image || '',
        price: Number(item.unitPrice || item.productId?.price || 0),
        category: item.productId?.category || '',
        quantity: item.quantity
      })),
      trackingHistory: order.trackingHistory,
      timeline: buildTimeline(order)
    };
  },

  /** Customer cancels their own order (only until packing starts). Paid orders are refunded automatically. */
  async cancelOrder(orderId, viewer, { reason, note } = {}) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId).select('userId orderStatus');
    if (!order) throw createError('Order not found.', 404);
    if (String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to cancel this order.', 403);
    }
    const code = String(reason || '').trim();
    const label = CUSTOMER_CANCEL_REASONS[code] || code.slice(0, 120);
    const result = await cancelOrderCore(orderId, {
      by: 'customer',
      reason: label,
      note: String(note || '').trim().slice(0, 300),
      actorId: viewer.userId,
      allowedStatuses: CUSTOMER_CANCEL_STATUSES,
      refund: 'auto'
    });
    const tracking = await this.getTracking(orderId, viewer);
    return { ...tracking, refundOutcome: result.refund.status };
  },

  /** Admin / manager cancels an order at any open stage. Paid orders are refunded automatically. */
  async cancelByStaff(orderId, actor, { reason, note } = {}) {
    assertObjectId(orderId, 'orderId');
    const result = await cancelOrderCore(orderId, {
      by: 'admin',
      reason: String(reason || 'Cancelled by the store').trim().slice(0, 120),
      note: String(note || '').trim().slice(0, 300),
      actorId: actor?.userId || null,
      allowedStatuses: ANY_OPEN_STATUS,
      refund: 'auto'
    });
    return result;
  },

  /**
   * Delivery person could not hand the order over (customer unavailable, wrong address, refused…).
   * The order is cancelled with the reason, the goods go back into stock, and a refund REQUEST is opened
   * for an admin to approve (full or partial) or reject — it is not automatic because it may be the customer's fault.
   */
  async cancelDelivery(orderId, agent, { reason, note } = {}) {
    assertObjectId(orderId, 'orderId');
    const code = String(reason || '').trim();
    if (!DELIVERY_CANCEL_REASONS[code]) throw createError('Choose a reason for not delivering.', 400);
    const text = String(note || '').trim().slice(0, 300);
    if (code === 'other' && !text) throw createError('Please describe the reason.', 400);

    const order = await Order.findById(orderId).select('assignedTo orderStatus');
    if (!order) throw createError('Order not found.', 404);
    if (String(order.assignedTo || '') !== String(agent?.userId || '')) {
      throw createError('This order is not assigned to you.', 403);
    }
    if (!['Shipped', 'Out for Delivery'].includes(order.orderStatus)) {
      throw createError(`An order that is ${order.orderStatus} cannot be marked as not delivered.`, 409);
    }

    const result = await cancelOrderCore(orderId, {
      by: 'delivery',
      reason: DELIVERY_CANCEL_REASONS[code],
      note: text,
      actorId: agent.userId,
      allowedStatuses: ['Shipped', 'Out for Delivery'],
      refund: 'request'
    });
    return { id: String(orderId), orderStatus: 'Cancelled', refund: result.refund.status };
  }
};

export default ordersService;
