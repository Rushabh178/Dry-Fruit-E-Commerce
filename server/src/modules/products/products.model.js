import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

const reviewSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'hidden'], default: 'approved' },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

const variantSchema = new mongoose.Schema(
  {
    weight: { type: String, required: true, trim: true }, // e.g. "250g", "500g", "1kg"
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 }
  },
  { _id: true }
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    discount: { type: Number, min: 0, max: 100, default: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lockedStock: { type: Number, min: 0, default: 0 },
    image: { type: String, required: true, trim: true },
    imagePublicId: { type: String, default: '', trim: true },
    category: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    reviewsCount: { type: Number, min: 0, default: 0 },
    featured: { type: Boolean, default: false },
    // Scarcity: customers only see "Only N left" when the admin switches this on, and only at/below the threshold.
    showStock: { type: Boolean, default: false },
    showStockBelow: { type: Number, min: 1, default: 10 },
    // Tax: blank gstRate = the store-wide default from Finance → Business settings.
    gstRate: { type: Number, min: 0, max: 40, default: null },
    hsnCode: { type: String, default: '', trim: true, maxlength: 8 },
    reviews: { type: [reviewSchema], default: [] },
    // Weight-based variants (optional — if empty, product uses base price/stock)
    variants: { type: [variantSchema], default: [] },
    // Product-page info blocks (one string per bullet). Empty = use the store-wide default / category text.
    benefits: { type: [String], default: [] },
    storageInstructions: { type: [String], default: [] },
    deliveryInfo: { type: [String], default: [] }
  },
  { timestamps: true }
);

productSchema.index({ category: 1 });
productSchema.index({ featured: 1 });
productSchema.index({ name: 1 });

productSchema.plugin(realtimePlugin('products', (p) => ({ id: p._id })));

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);

export default Product;
