import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    razorpayOrderId:   { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, required: true, unique: true, index: true },
    amount:   { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', trim: true },
    status:   { type: String, enum: ['created', 'captured', 'failed'], default: 'captured' },
    userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // linked to an Order once the order lifecycle begins
    orderId:  { type: mongoose.Schema.Types.ObjectId, ref: 'Order' }
  },
  { timestamps: true }
);

const Payment = mongoose.models.Payment || mongoose.model('Payment', paymentSchema);

export default Payment;
