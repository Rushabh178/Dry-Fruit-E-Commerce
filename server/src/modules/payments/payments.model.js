import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

const paymentSchema = new mongoose.Schema(
  {
    razorpayOrderId:   { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, default: '', trim: true },
    amount:   { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', trim: true },
    status:   { type: String, enum: ['created', 'captured', 'failed', 'expired'], default: 'created' },
    userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // linked to an Order once the order lifecycle begins
    orderId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    couponCode: { type: String, default: '', trim: true, uppercase: true },
    reservationExpiresAt: { type: Date, default: null },
    refundStatus: {
      type: String,
      enum: ['none', 'requested', 'processed', 'rejected'],
      default: 'none'
    },
    refundAmount: { type: Number, default: 0, min: 0 },
    refundReason: { type: String, default: '', trim: true },
    refundRequestedAt: { type: Date, default: null },
    refundProcessedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

paymentSchema.index(
  { razorpayPaymentId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      razorpayPaymentId: { $type: 'string', $gt: '' }
    }
  }
);

paymentSchema.plugin(realtimePlugin('payments', (p) => ({ id: p._id, userId: p.userId })));

const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);

export default Payment;
