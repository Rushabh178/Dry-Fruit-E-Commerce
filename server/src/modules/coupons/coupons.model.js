import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ['fixed', 'percentage'], required: true },
    value: { type: Number, required: true, min: 0.01 },
    minOrderValue: { type: Number, default: 0, min: 0 },
    expiryDate: { type: Date, required: true },
    // Total redemptions available across all customers. null = unlimited (valid until expiry).
    usageLimit: { type: Number, default: null, min: 1 },
    // How many times ONE customer may use it.
    perUserLimit: { type: Number, default: 1, min: 1 },
    // 'per_user' = festival style (everyone can use it until expiry),
    // 'limited'  = first-N-customers style (stops when usageLimit is reached).
    usageMode: { type: String, enum: ['per_user', 'limited'], default: 'limited' },
    // One entry per redemption (a customer appears once per use).
    usedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

couponSchema.plugin(realtimePlugin('coupons'));

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);

export default Coupon;
