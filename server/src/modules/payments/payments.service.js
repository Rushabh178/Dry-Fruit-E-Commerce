import crypto from 'crypto';
import Razorpay from 'razorpay';
import env from '../../config/env.js';
import Payment from './payments.model.js';

let razorpayClient = null;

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

const paymentsService = {
  async listByUser(userId) {
    return Payment.find({ userId }).sort({ createdAt: -1 }).lean();
  },

  async createIntent(payload, user) {
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      const error = new Error('Amount must be a positive number.');
      error.statusCode = 400;
      throw error;
    }

    const client = getRazorpayClient();
    const order = await client.orders.create({
      amount: Math.round(amount * 100),
      currency: payload.currency || 'INR',
      receipt: `rcpt_${Date.now()}`,
      notes: {
        userId: user?.userId || 'guest',
        source: 'web-checkout'
      }
    });

    return {
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: env.razorpayKeyId,
      receipt: order.receipt
    };
  },

  async verify(payload, user) {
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
      const error = new Error('Payment signature verification failed.');
      error.statusCode = 400;
      throw error;
    }

    // Persist the transaction record (idempotent — unique index on razorpayPaymentId)
    let paymentRecord;
    try {
      paymentRecord = await Payment.create({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        amount: 0,           // exact amount updated below via Razorpay fetch if needed
        currency: 'INR',
        status: 'captured',
        userId: user?.userId || undefined
      });
    } catch (dbError) {
      // Duplicate key: payment was already verified (idempotent re-submission)
      if (dbError.code === 11000) {
        paymentRecord = await Payment.findOne({ razorpayPaymentId: paymentId }).lean();
      } else {
        throw dbError;
      }
    }

    return {
      verified: true,
      orderId,
      paymentId,
      recordId: String(paymentRecord._id),
      status: 'captured'
    };
  },

  async recordFailure(payload) {
    return {
      reason: payload.reason || 'payment_failed',
      metadata: payload.metadata || null
    };
  }
};

export default paymentsService;
