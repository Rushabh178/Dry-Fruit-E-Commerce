import Razorpay from 'razorpay';
import mongoose from 'mongoose';
import env from '../../config/env.js';
import Payment from './payments.model.js';

/**
 * Refund rules (one place, so every path behaves the same):
 *  - Only a captured payment can be refunded, never more than was captured, and only once.
 *  - requested → processing → processed | rejected. "processing" is claimed atomically, so two clicks
 *    (or a customer cancel racing an admin) can never send two refunds to Razorpay.
 *  - If Razorpay fails the payment goes back to "requested" with the error saved, so it can be retried.
 */

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const toPaise = (rupees) => Math.round(Number(rupees) * 100);

let client = null;
/** Tests inject a fake Razorpay client here. */
export function setRazorpayClient(next) {
  client = next;
}
function razorpay() {
  if (client) return client;
  if (!env.razorpayKeyId || !env.razorpayKeySecret) throw fail('Razorpay keys are not configured.', 500);
  client = new Razorpay({ key_id: env.razorpayKeyId, key_secret: env.razorpayKeySecret });
  return client;
}

const razorpayMessage = (error) =>
  String(error?.error?.description || error?.description || error?.message || 'Refund failed at the payment gateway.');

const refundsService = {
  /**
   * Mark the order's captured payment as "refund requested". Returns the payment, or null when there is
   * nothing to refund (unpaid / failed payment). Safe to call twice.
   */
  async requestForOrder(orderId, { reason = '', source = 'system', amount } = {}) {
    const payment = await Payment.findOne({ orderId, status: 'captured' }).sort({ createdAt: -1 });
    if (!payment) return null;
    if (['requested', 'processing', 'processed'].includes(payment.refundStatus)) return payment;

    const wanted = amount === undefined ? payment.amount : Number(amount);
    payment.refundStatus = 'requested';
    payment.refundAmount = Math.min(Math.max(wanted, 0), payment.amount);
    payment.refundReason = String(reason || '').trim();
    payment.refundSource = source;
    payment.refundRequestedAt = new Date();
    payment.refundProcessedAt = null;
    payment.refundError = '';
    await payment.save();
    return payment;
  },

  /** Send the refund to Razorpay. `amount` (rupees) may be lower than the request for a partial refund. */
  async issue(paymentId, { amount, actorId = null } = {}) {
    if (!mongoose.Types.ObjectId.isValid(String(paymentId || ''))) throw fail('Invalid paymentId.');

    // Atomic claim: only one caller gets to move requested → processing.
    const claimed = await Payment.findOneAndUpdate(
      { _id: paymentId, refundStatus: 'requested', status: 'captured' },
      { $set: { refundStatus: 'processing', refundError: '' } },
      { new: true }
    );
    if (!claimed) {
      const existing = await Payment.findById(paymentId).select('status refundStatus');
      if (!existing) throw fail('Payment not found.', 404);
      if (existing.status !== 'captured') throw fail('Only a paid order can be refunded.', 409);
      throw fail(
        existing.refundStatus === 'processed'
          ? 'This payment has already been refunded.'
          : existing.refundStatus === 'processing'
            ? 'A refund for this payment is already being processed.'
            : 'There is no open refund request for this payment.',
        409
      );
    }

    const requested = amount === undefined || amount === null || amount === '' ? claimed.refundAmount || claimed.amount : Number(amount);
    if (!Number.isFinite(requested) || requested <= 0 || requested > claimed.amount) {
      await Payment.updateOne({ _id: claimed._id }, { $set: { refundStatus: 'requested' } });
      throw fail(`Refund amount must be between 1 and ${claimed.amount}.`);
    }
    if (!claimed.razorpayPaymentId) {
      await Payment.updateOne({ _id: claimed._id }, { $set: { refundStatus: 'requested', refundError: 'No gateway payment id on record.' } });
      throw fail('This payment has no gateway payment id, so it cannot be refunded automatically.', 409);
    }

    try {
      const result = await razorpay().payments.refund(claimed.razorpayPaymentId, {
        amount: toPaise(requested),
        speed: 'normal',
        notes: { orderId: String(claimed.orderId || ''), reason: claimed.refundReason || '' }
      });
      claimed.refundStatus = 'processed';
      claimed.refundAmount = requested;
      claimed.razorpayRefundId = String(result?.id || '');
      claimed.refundProcessedAt = new Date();
      claimed.refundDecidedBy = actorId || null;
      claimed.refundError = '';
      await claimed.save();
      return claimed;
    } catch (error) {
      const message = razorpayMessage(error);
      await Payment.updateOne({ _id: claimed._id }, { $set: { refundStatus: 'requested', refundError: message } });
      throw fail(`Refund failed: ${message}`, 502);
    }
  },

  /** Decline a refund request (e.g. the customer refused a delivery without a good reason). */
  async reject(paymentId, { reason = '', actorId = null } = {}) {
    if (!mongoose.Types.ObjectId.isValid(String(paymentId || ''))) throw fail('Invalid paymentId.');
    const updated = await Payment.findOneAndUpdate(
      { _id: paymentId, refundStatus: 'requested' },
      {
        $set: {
          refundStatus: 'rejected',
          refundProcessedAt: new Date(),
          refundDecidedBy: actorId || null,
          ...(reason ? { refundReason: String(reason).trim() } : {})
        }
      },
      { new: true }
    );
    if (!updated) throw fail('There is no open refund request to reject.', 409);
    return updated;
  },

  /** Request + send immediately. Never throws: on failure the request stays open for an admin to retry. */
  async autoRefund(orderId, options = {}) {
    try {
      const payment = await this.requestForOrder(orderId, options);
      if (!payment) return { status: 'not_paid' };
      if (payment.refundStatus === 'processed') return { status: 'processed', payment };
      if (payment.refundStatus !== 'requested') return { status: payment.refundStatus, payment };
      const done = await this.issue(payment._id, { actorId: options.actorId });
      return { status: 'processed', payment: done };
    } catch (error) {
      return { status: 'pending', error: error.message };
    }
  },

  /** Compact view for the admin / customer UI. */
  summarize(payment) {
    if (!payment) return null;
    return {
      status: payment.refundStatus || 'none',
      amount: Number(payment.refundAmount || 0),
      reason: payment.refundReason || '',
      source: payment.refundSource || '',
      error: payment.refundError || '',
      requestedAt: payment.refundRequestedAt || null,
      processedAt: payment.refundProcessedAt || null,
      paid: payment.status === 'captured',
      paymentId: String(payment._id),
      paidAmount: Number(payment.amount || 0)
    };
  }
};

export default refundsService;
