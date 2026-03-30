import mongoose from 'mongoose';
import Order, { ORDER_STATUSES } from './orders.model.js';
import Payment from '../payments/payments.model.js';
import Product from '../products/products.model.js';

const ORDER_FLOW = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered'
];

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

function canCustomerCancel(order) {
  return ['Placed', 'Confirmed', 'Packed'].includes(order.orderStatus);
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
    return Order.find({}).sort({ createdAt: -1 }).limit(200).populate('userId', 'name email').lean();
  },

  async getById(orderId, viewer) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId).lean();
    if (!order) {
      throw createError('Order not found.', 404);
    }

    const isAdmin = viewer?.role === 'admin';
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

    const order = await Order.create({
      userId: user.userId,
      items: normalizedItems,
      total,
      shippingAddress: normalizeShippingAddress(payload.shippingAddress),
      orderStatus: 'Placed',
      trackingHistory: [{ status: 'Placed', time: new Date() }]
    });

    return order.toObject();
  },

  async updateStatus(orderId, payload) {
    assertObjectId(orderId, 'orderId');

    const nextStatus = String(payload.orderStatus || '').trim();
    if (!ORDER_STATUSES.includes(nextStatus)) {
      throw createError('Invalid orderStatus value.');
    }

    const order = await Order.findById(orderId);
    if (!order) {
      throw createError('Order not found.', 404);
    }

    if (!canTransition(order.orderStatus, nextStatus)) {
      throw createError(`Invalid status transition from ${order.orderStatus} to ${nextStatus}.`);
    }

    if (order.orderStatus === nextStatus) {
      return order.toObject();
    }

    order.orderStatus = nextStatus;
    order.trackingHistory.push({ status: nextStatus, time: new Date() });
    await order.save();

    return order.toObject();
  },

  async getTracking(orderId, viewer) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId)
      .populate('items.productId', 'name image price category')
      .lean();

    if (!order) {
      throw createError('Order not found.', 404);
    }

    const isAdmin = viewer?.role === 'admin';
    if (!isAdmin && String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to access this order.', 403);
    }

    const paymentRecord = await Payment.findOne({ orderId: order._id }).sort({ createdAt: -1 }).lean();

    return {
      orderId: String(order._id),
      orderStatus: order.orderStatus,
      deliveryStatus: order.orderStatus,
      paymentStatus: normalizePaymentStatus(paymentRecord, order),
      shippingAddress: order.shippingAddress,
      expectedDeliveryDate: getExpectedDeliveryDate(order),
      cancelAllowed: canCustomerCancel(order),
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

  async cancelOrder(orderId, viewer) {
    assertObjectId(orderId, 'orderId');
    const order = await Order.findById(orderId);
    if (!order) {
      throw createError('Order not found.', 404);
    }

    if (String(order.userId) !== String(viewer?.userId || '')) {
      throw createError('You are not allowed to cancel this order.', 403);
    }

    if (!canCustomerCancel(order)) {
      throw createError('This order can no longer be cancelled.', 409);
    }

    if (order.paymentPending) {
      for (const item of order.items) {
        await Product.findOneAndUpdate(
          { _id: item.productId, lockedStock: { $gte: item.quantity } },
          { $inc: { lockedStock: -item.quantity } }
        );
      }
      await Payment.updateMany(
        { orderId: order._id, status: 'created' },
        { $set: { status: 'failed', reservationExpiresAt: null } }
      );
    } else {
      for (const item of order.items) {
        await Product.findByIdAndUpdate(item.productId, { $inc: { stock: item.quantity } });
      }
    }

    order.paymentPending = false;
    order.stockReservedUntil = null;
    order.orderStatus = 'Cancelled';
    if (!order.trackingHistory.some((item) => item.status === 'Cancelled')) {
      order.trackingHistory.push({ status: 'Cancelled', time: new Date() });
    }
    await order.save();

    return this.getTracking(orderId, viewer);
  }
};

export default ordersService;
