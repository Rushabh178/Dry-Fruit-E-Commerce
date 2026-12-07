import { getSettings } from '../accounting/accounting.service.js';
import { orderFigures, taxSummary } from '../accounting/order-tax.js';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import env from '../../config/env.js';
import { sendOrderConfirmationEmail } from '../../utils/emailService.js';
import invoiceService from '../accounting/invoices.service.js';
import couponsService from '../coupons/coupons.service.js';
import Order from '../orders/orders.model.js';
import Product from '../products/products.model.js';
import { assertDeliverable } from '../service-area/service-area.service.js';
import Payment from './payments.model.js';
import User from '../users/users.model.js';

let razorpayClient = null;
const RESERVATION_WINDOW_MS = 10 * 60 * 1000;
const DELIVERY_FEE = Number.isFinite(env.deliveryFee) ? env.deliveryFee : 99;
const FREE_DELIVERY_THRESHOLD = Number.isFinite(env.freeDeliveryThreshold)
  ? env.freeDeliveryThreshold
  : 1000;

function getRazorpayClient() {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) {
    const error = new Error('Razorpay keys are not configured.');
    error.statusCode = 500;
    throw error;
  }

  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret
    });
  }

  return razorpayClient;
}

function buildError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function assertObjectId(value, fieldName) {
  if (!mongoose.Types.ObjectId.isValid(String(value || ''))) {
    throw buildError(`${fieldName} is invalid.`, 400);
  }
}

function normalizePositiveNumber(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw buildError(`${fieldName} must be a valid non-negative number.`, 400);
  }

  return parsed;
}

function resolveRequestedVariant(product, rawItem) {
  const variants = Array.isArray(product?.variants) ? product.variants : [];
  if (variants.length === 0) {
    return null;
  }

  const rawVariantId = String(rawItem?.variantId || '').trim();
  const rawVariantWeight = String(rawItem?.variantWeight || '').trim().toLowerCase();

  if (!rawVariantId && !rawVariantWeight) {
    return null;
  }

  let variant = null;
  if (rawVariantId && mongoose.Types.ObjectId.isValid(rawVariantId)) {
    variant = variants.find((item) => String(item?._id || '') === rawVariantId) || null;
  }

  if (!variant && rawVariantWeight) {
    variant =
      variants.find((item) => String(item?.weight || '').trim().toLowerCase() === rawVariantWeight) || null;
  }

  if (!variant) {
    throw buildError('Selected variant is invalid for one or more items.', 400);
  }

  return variant;
}

function normalizeShippingAddress(address) {
  const payload = address && typeof address === 'object' ? address : null;
  if (!payload) {
    throw buildError('Delivery address is required.', 400);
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
      throw buildError(`Delivery address ${field} is required.`, 400);
    }
  }

  if (!/^\d{10}$/.test(normalized.phone.replace(/\s/g, ''))) {
    throw buildError('Delivery address phone must be a valid 10-digit number.', 400);
  }

  if (!/^\d{6}$/.test(normalized.pincode)) {
    throw buildError('Delivery address PIN code must be a valid 6-digit number.', 400);
  }

  if (!['home', 'office', 'other'].includes(normalized.type)) {
    throw buildError('Delivery address type must be home, office, or other.', 400);
  }

  return normalized;
}

async function releaseLockedStockForOrder(order) {
  for (const item of order.items) {
    await Product.findOneAndUpdate(
      {
        _id: item.productId,
        lockedStock: { $gte: item.quantity }
      },
      { $inc: { lockedStock: -item.quantity } },
      { new: false }
    );
  }
}

function appendTrackingIfMissing(orderDoc, status) {
  const exists = orderDoc.trackingHistory.some((item) => item.status === status);
  if (!exists) {
    orderDoc.trackingHistory.push({ status, time: new Date() });
  }
}

async function expireOrderReservation(orderDoc) {
  await releaseLockedStockForOrder(orderDoc);
  orderDoc.paymentPending = false;
  orderDoc.stockReservedUntil = null;
  orderDoc.orderStatus = 'Cancelled';
  orderDoc.cancellation = { by: 'system', reason: 'Payment was not completed in time', note: '', at: new Date(), actorId: null };
  appendTrackingIfMissing(orderDoc, 'Cancelled');
  await orderDoc.save();
}

async function releaseExpiredReservations() {
  const expiredOrders = await Order.find({
    paymentPending: true,
    stockReservedUntil: { $lte: new Date() }
  });

  for (const order of expiredOrders) {
    await expireOrderReservation(order);

    await Payment.updateMany(
      { orderId: order._id, status: 'created' },
      { $set: { status: 'expired' } }
    );
  }
}

const paymentsService = {
  getFeeRules() {
    return {
      deliveryFee: DELIVERY_FEE,
      freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD
    };
  },

  async listByUser(userId) {
    await releaseExpiredReservations();
    return Payment.find({ userId }).sort({ createdAt: -1 }).lean();
  },

  async createIntent(payload, user) {
    await releaseExpiredReservations();

    if (!user?.userId) {
      throw buildError('Authentication required to start payment.', 401);
    }

    const cartItems = Array.isArray(payload.items) ? payload.items : [];
    if (cartItems.length === 0) {
      throw buildError('At least one cart item is required.');
    }

    const shippingAddress = normalizeShippingAddress(payload.address);
    await assertDeliverable(shippingAddress.pincode);

    const requestedDeliveryFee = normalizePositiveNumber(payload.deliveryFee || 0, 'deliveryFee');
    const requestedAmount = normalizePositiveNumber(payload.amount, 'amount');
    const currency = String(payload.currency || 'INR').trim();

    const normalizedItems = [];
    const reservedItems = [];
    let subtotal = 0;

    try {
      for (const rawItem of cartItems) {
        assertObjectId(rawItem.productId, 'productId');

        const quantity = Number(rawItem.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) {
          throw buildError('Item quantity must be an integer greater than 0.');
        }

        const sourceProduct = await Product.findById(rawItem.productId)
          .select('price variants weight stock lockedStock')
          .lean();
        if (!sourceProduct) {
          throw buildError('One or more products are unavailable.', 404);
        }

        const selectedVariant = resolveRequestedVariant(sourceProduct, rawItem);
        if (selectedVariant && Number(selectedVariant.stock || 0) < quantity) {
          throw buildError('One or more selected variants are out of stock.', 409);
        }

        const reservedProduct = await Product.findOneAndUpdate(
          {
            _id: rawItem.productId,
            $expr: {
              $gte: [{ $subtract: ['$stock', '$lockedStock'] }, quantity]
            }
          },
          { $inc: { lockedStock: quantity } },
          { new: true }
        ).lean();

        if (!reservedProduct) {
          throw buildError('One or more products are out of stock.', 409);
        }

        const unitPrice = Number(selectedVariant ? selectedVariant.price : reservedProduct.price);

        reservedItems.push({ productId: rawItem.productId, quantity });
        normalizedItems.push({
          productId: rawItem.productId,
          variantId: selectedVariant?._id ? String(selectedVariant._id) : null,
          variantWeight: selectedVariant?.weight ? String(selectedVariant.weight) : '',
          quantity,
          unitPrice
        });

        subtotal += unitPrice * quantity;
      }
    } catch (error) {
      for (const item of reservedItems) {
        await Product.findOneAndUpdate(
          { _id: item.productId, lockedStock: { $gte: item.quantity } },
          { $inc: { lockedStock: -item.quantity } }
        );
      }

      throw error;
    }

    const computedDeliveryFee = subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
    const orderValue = Number((subtotal + computedDeliveryFee).toFixed(2));

    if (Math.abs(computedDeliveryFee - requestedDeliveryFee) > 0.01) {
      for (const item of reservedItems) {
        await Product.findOneAndUpdate(
          { _id: item.productId, lockedStock: { $gte: item.quantity } },
          { $inc: { lockedStock: -item.quantity } }
        );
      }

      throw buildError('Delivery fee mismatch. Please refresh checkout and retry.', 409);
    }
    let discount = 0;

    if (payload.couponCode) {
      const couponValidation = await couponsService.validateCoupon(
        { code: payload.couponCode, orderValue },
        user
      );
      discount = Number(couponValidation.discount || 0);
    }

    const finalAmount = Number((orderValue - discount).toFixed(2));
    if (Math.abs(finalAmount - requestedAmount) > 0.01) {
      for (const item of reservedItems) {
        await Product.findOneAndUpdate(
          { _id: item.productId, lockedStock: { $gte: item.quantity } },
          { $inc: { lockedStock: -item.quantity } }
        );
      }

      throw buildError('Pricing mismatch. Please refresh checkout and retry.', 409);
    }

    // Record the GST inside this total now, so a later rate change never rewrites an old bill.
    const settings = await getSettings();
    const gstReady = !settings.gstin || Boolean(settings.state);
    let tax = null;
    if (gstReady) {
      const figures = await orderFigures({ items: normalizedItems, deliveryFee: computedDeliveryFee, discount, total: finalAmount, shippingAddress }, settings);
      figures.lines.forEach((line, i) => {
        normalizedItems[i].gstRate = line.gstRate;
      });
      tax = taxSummary(figures);
    }

    const orderDoc = await Order.create({
      userId: user.userId,
      tax,
      items: normalizedItems,
      subtotal: Number(subtotal.toFixed(2)),
      deliveryFee: computedDeliveryFee,
      discount,
      total: finalAmount,
      currency,
      shippingAddress,
      paymentPending: true,
      stockReservedUntil: new Date(Date.now() + RESERVATION_WINDOW_MS),
      orderStatus: 'Placed',
      trackingHistory: [{ status: 'Placed', time: new Date() }]
    });

    const client = getRazorpayClient();
    const order = await client.orders.create({
      amount: Math.round(finalAmount * 100),
      currency,
      receipt: `rcpt_${Date.now()}`,
      notes: {
        userId: user.userId,
        source: 'web-checkout',
        orderId: String(orderDoc._id)
      }
    });

    await Payment.create({
      razorpayOrderId: order.id,
      amount: finalAmount,
      currency: order.currency,
      status: 'created',
      userId: user.userId,
      orderId: orderDoc._id,
      reservationExpiresAt: orderDoc.stockReservedUntil,
      couponCode: payload.couponCode ? String(payload.couponCode).trim().toUpperCase() : ''
    });

    return {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
      receipt: order.receipt,
      reservationExpiresAt: orderDoc.stockReservedUntil,
      computed: {
        subtotal: Number(subtotal.toFixed(2)),
        deliveryFee: computedDeliveryFee,
        discount,
        finalAmount
      }
    };
  },

  /** The GST contained in a cart, for the checkout summary. Display only: nothing is saved. */
  async taxPreview(payload = {}) {
    const raw = Array.isArray(payload.items) ? payload.items.slice(0, 50) : [];
    const items = raw
      .map((i) => ({ productId: String(i?.productId || ''), quantity: Number(i?.quantity), unitPrice: Number(i?.unitPrice) }))
      .filter((i) => i.quantity > 0 && i.unitPrice >= 0);
    const settings = await getSettings();
    if (!settings.gstin || !items.length) return taxSummary({ registered: false, interState: false, taxable: 0, cgst: 0, sgst: 0, igst: 0 });
    const deliveryFee = Math.max(0, Number(payload.deliveryFee) || 0);
    const value = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) + deliveryFee;
    const discount = Math.min(value, Math.max(0, Number(payload.discount) || 0));
    const total = Number((value - discount).toFixed(2));
    return taxSummary(await orderFigures({ items, deliveryFee, discount, total, shippingAddress: { state: String(payload.state || '') } }, settings));
  },

  async verify(payload, user) {
    await releaseExpiredReservations();

    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature
    } = payload;

    // HMAC-SHA256 signature verification
    const expectedSignature = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    // Use timingSafeEqual to prevent timing attacks
    const expectedBuf = Buffer.from(expectedSignature, 'hex');
    const receivedBuf = Buffer.from(signature, 'hex');

    const verified =
      expectedBuf.length === receivedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, receivedBuf);

    if (!verified) {
      throw buildError('Payment signature verification failed.');
    }

    const paymentRecord = await Payment.findOne({ razorpayOrderId: orderId });
    if (!paymentRecord) {
      throw buildError('Payment order context not found.', 404);
    }

    if (paymentRecord.status === 'captured' && paymentRecord.razorpayPaymentId === paymentId) {
      return {
        verified: true,
        orderId,
        paymentId,
        recordId: String(paymentRecord._id),
        status: 'captured',
        couponRedemption: null
      };
    }

    const orderDoc = await Order.findById(paymentRecord.orderId);
    if (!orderDoc) {
      throw buildError('Linked order not found for payment.', 404);
    }

    if (!orderDoc.paymentPending) {
      throw buildError('Order is no longer in pending payment state.', 409);
    }

    if (orderDoc.stockReservedUntil && orderDoc.stockReservedUntil.getTime() < Date.now()) {
      await expireOrderReservation(orderDoc);
      paymentRecord.status = 'expired';
      await paymentRecord.save();
      throw buildError('Stock reservation expired. Please retry checkout.', 409);
    }

    const finalizedItems = [];
    try {
      for (const item of orderDoc.items) {
        const hasVariant = item.variantId && mongoose.Types.ObjectId.isValid(String(item.variantId));

        const query = hasVariant
          ? {
              _id: item.productId,
              stock: { $gte: item.quantity },
              lockedStock: { $gte: item.quantity },
              variants: {
                $elemMatch: {
                  _id: new mongoose.Types.ObjectId(String(item.variantId)),
                  stock: { $gte: item.quantity }
                }
              }
            }
          : {
              _id: item.productId,
              stock: { $gte: item.quantity },
              lockedStock: { $gte: item.quantity }
            };

        const update = hasVariant
          ? {
              $inc: {
                stock: -item.quantity,
                lockedStock: -item.quantity,
                'variants.$[variant].stock': -item.quantity
              }
            }
          : { $inc: { stock: -item.quantity, lockedStock: -item.quantity } };

        const options = hasVariant
          ? {
              new: false,
              arrayFilters: [{ 'variant._id': new mongoose.Types.ObjectId(String(item.variantId)) }]
            }
          : { new: false };

        const updatedProduct = await Product.findOneAndUpdate(query, update, options);

        if (!updatedProduct) {
          throw buildError('Could not finalize stock for one or more items.', 409);
        }

        finalizedItems.push(item);
      }
    } catch (error) {
      for (const item of finalizedItems) {
        await Product.findByIdAndUpdate(item.productId, {
          $inc: { stock: item.quantity, lockedStock: item.quantity }
        });
      }

      throw error;
    }

    orderDoc.paymentPending = false;
    orderDoc.stockReservedUntil = null;
    orderDoc.orderStatus = 'Confirmed';
    appendTrackingIfMissing(orderDoc, 'Confirmed');
    await orderDoc.save();

    paymentRecord.status = 'captured';
    paymentRecord.razorpayPaymentId = paymentId;
    paymentRecord.reservationExpiresAt = null;
    await paymentRecord.save();

    try {
      const owner = await User.findById(orderDoc.userId).select('name email').lean();

      // The tax invoice is issued and stored now, in payment order. If it cannot be issued yet (for example the
      // business details are incomplete) the confirmation still goes out, and finance can issue it later.
      let invoiceFile = null;
      try {
        invoiceFile = await invoiceService.readInvoiceFile(await invoiceService.issueInvoice(orderDoc._id));
      } catch (invoiceError) {
        console.error('Invoice not issued at payment time:', invoiceError?.message);
      }

      await sendOrderConfirmationEmail({
        to: owner?.email,
        customerName: owner?.name,
        order: orderDoc,
        invoiceBuffer: invoiceFile?.buffer,
        invoiceFileName: invoiceFile?.fileName
      });
    } catch (_error) {
      // Do not roll back successful payment capture on notification failure.
    }

    let couponRedemption = null;
    if (paymentRecord.couponCode) {
      couponRedemption = await couponsService.markCouponUsed({
        code: paymentRecord.couponCode,
        userId: user?.userId
      });
    }

    return {
      verified: true,
      orderId,
      paymentId,
      recordId: String(paymentRecord._id),
      status: 'captured',
      couponRedemption
    };
  },

  async recordFailure(payload) {
    await releaseExpiredReservations();

    const failureOrderId =
      payload.razorpayOrderId || payload.metadata?.order_id || payload.metadata?.razorpay_order_id;

    if (failureOrderId) {
      const paymentRecord = await Payment.findOne({ razorpayOrderId: failureOrderId });
      if (paymentRecord && paymentRecord.status === 'created') {
        const orderDoc = await Order.findById(paymentRecord.orderId);
        if (orderDoc && orderDoc.paymentPending) {
          await expireOrderReservation(orderDoc);
        }

        paymentRecord.status = 'failed';
        paymentRecord.reservationExpiresAt = null;
        await paymentRecord.save();
      }
    }

    return {
      reason: payload.reason || 'payment_failed',
      metadata: payload.metadata || null
    };
  },

  async requestRefund(orderId, user, payload = {}) {
    assertObjectId(orderId, 'orderId');

    if (!user?.userId) {
      throw buildError('Authentication required.', 401);
    }

    const payment = await Payment.findOne({ orderId }).sort({ createdAt: -1 });
    if (!payment) {
      throw buildError('Payment record not found for this order.', 404);
    }

    if (String(payment.userId) !== String(user.userId)) {
      throw buildError('You are not allowed to request refund for this payment.', 403);
    }

    if (payment.status !== 'captured') {
      throw buildError('Refund can only be requested for paid orders.', 409);
    }

    // Store policy: no refund or exchange on a placed order. The only refunds are for cancelled orders
    // (cancel before packing, or a failed delivery), and those are created automatically.
    const order = await Order.findById(orderId).select('orderStatus');
    if (!order || order.orderStatus !== 'Cancelled') {
      throw buildError(
        'Refunds are not available for placed orders — there is no refund or exchange once an order is packed or delivered. You can cancel an order for a full refund until packing starts.',
        409
      );
    }

    if (['requested', 'processed'].includes(payment.refundStatus || 'none')) {
      throw buildError('Refund request already exists for this payment.', 409);
    }

    payment.refundStatus = 'requested';
    payment.refundReason = String(payload.reason || '').trim();
    payment.refundRequestedAt = new Date();
    payment.refundAmount = Number(payment.amount || 0);
    payment.refundProcessedAt = null;
    await payment.save();

    return {
      paymentId: String(payment._id),
      orderId: String(payment.orderId),
      refundStatus: payment.refundStatus,
      refundRequestedAt: payment.refundRequestedAt,
      refundAmount: payment.refundAmount
    };
  }
};

export default paymentsService;
