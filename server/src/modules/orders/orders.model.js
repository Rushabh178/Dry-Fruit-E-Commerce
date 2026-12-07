import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

export const ORDER_STATUSES = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled'
];

const trackingEventSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    time: { type: Date, required: true, default: Date.now }
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    variantId: { type: mongoose.Schema.Types.ObjectId, default: null },
    variantWeight: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, default: null }, // the rate in force when ordered
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    landmark: { type: String, default: '', trim: true },
    type: { type: String, enum: ['home', 'office', 'other'], default: 'home' }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    // GST inside `total`, as decided when the order was placed. Null on orders from before this was recorded.
    tax: {
      type: new mongoose.Schema(
        {
          registered: { type: Boolean, default: false },
          interState: { type: Boolean, default: false },
          taxable: { type: Number, default: 0 },
          cgst: { type: Number, default: 0 },
          sgst: { type: Number, default: 0 },
          igst: { type: Number, default: 0 }
        },
        { _id: false }
      ),
      default: null
    },
    deliveryFee: { type: Number, required: true, min: 0, default: 0 },
    discount: { type: Number, required: true, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0 },
    currency: { type: String, trim: true, default: 'INR' },
    shippingAddress: { type: shippingAddressSchema, required: true },
    paymentPending: { type: Boolean, default: false },
    stockReservedUntil: { type: Date, default: null },
    orderStatus: { type: String, enum: ORDER_STATUSES, default: 'Placed', required: true },
    // Delivery assignment (set by inventory manager / admin)
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedAt: { type: Date, default: null },
    // "Send to all delivery staff": first to accept gets it; unclaimed after expiry → escalated to admin/inventory.
    dispatch: {
      type: new mongoose.Schema(
        {
          status: { type: String, enum: ['none', 'open', 'accepted', 'escalated'], default: 'none' },
          openedAt: { type: Date, default: null },
          expiresAt: { type: Date, default: null }
        },
        { _id: false }
      ),
      default: () => ({ status: 'none' })
    },
    // One-time code the customer tells the delivery person. Never returned by default.
    deliveryOtp: { type: String, default: '', select: false },
    deliveryOtpAttempts: { type: Number, default: 0, select: false },
    deliveryProof: {
      type: new mongoose.Schema(
        {
          photoUrl: { type: String, default: '' },
          deliveredAt: { type: Date, default: null },
          deliveredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
        },
        { _id: false }
      ),
      default: () => ({})
    },
    // Why / by whom the order was cancelled (customer, admin, delivery person, or the system on payment expiry).
    cancellation: {
      type: new mongoose.Schema(
        {
          by: { type: String, enum: ['customer', 'admin', 'delivery', 'system'], required: true },
          reason: { type: String, default: '', trim: true },
          note: { type: String, default: '', trim: true },
          at: { type: Date, default: Date.now },
          actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }
        },
        { _id: false }
      ),
      default: null
    },
    trackingHistory: { type: [trackingEventSchema], default: [] }
  },
  { timestamps: true }
);

orderSchema.pre('save', function ensurePlacedTracking(next) {
  if (this.trackingHistory.length === 0) {
    this.trackingHistory = [{ status: 'Placed', time: new Date() }];
  }

  if (!this.orderStatus) {
    this.orderStatus = this.trackingHistory[this.trackingHistory.length - 1].status;
  }

  return next();
});

// Index for per-user order listing (listByUser)
orderSchema.index({ userId: 1, createdAt: -1 });

// Index for releaseExpiredReservations — scans pending+expired docs only
orderSchema.index({ paymentPending: 1, stockReservedUntil: 1 });

// Index for admin order listing sorted by date
orderSchema.index({ createdAt: -1 });

// Index for delivery agent task lists
orderSchema.index({ assignedTo: 1, orderStatus: 1 });

orderSchema.plugin(realtimePlugin('orders', (o) => ({ id: o._id, userId: o.userId, assignedTo: o.assignedTo })));

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);

export default Order;
