import mongoose from 'mongoose';
import { realtimePlugin } from '../../utils/realtime.js';

const bannerSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: '' },
    subtitle: { type: String, trim: true, default: '' },
    image: { type: String, trim: true, default: '' },
    imagePublicId: { type: String, trim: true, default: '' },
    ctaText: { type: String, trim: true, default: 'Shop Now' },
    ctaLink: { type: String, trim: true, default: '/products' },
    isActive: { type: Boolean, default: false },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null }
  },
  { _id: true }
);

const siteSettingsSchema = new mongoose.Schema(
  {
    // Singleton key — always upserted with key: 'main'
    key: { type: String, default: 'main', unique: true },

    // Hero section
    hero: {
      title: { type: String, trim: true, default: 'The Art of Nourishment, Curated in Gold' },
      subtitle: {
        type: String,
        trim: true,
        default:
          'Discover hand-selected dry fruits sourced for purity, freshness, and exquisite flavor.'
      },
      eyebrow: { type: String, trim: true, default: 'Premium Organic Dry Fruits' }, // small label above the title
      ctaText: { type: String, trim: true, default: 'Shop Signature Collection' },
      ctaLink: { type: String, trim: true, default: '/products' },
      secondaryCtaText: { type: String, trim: true, default: 'View Seasonal Offers' },
      secondaryCtaLink: { type: String, trim: true, default: '#offers' },
      image: { type: String, trim: true, default: '' },
      imagePublicId: { type: String, trim: true, default: '' }
    },

    // Sale control
    sale: {
      isActive: { type: Boolean, default: false },
      title: { type: String, trim: true, default: 'Premium Sale' },
      discount: { type: Number, min: 0, max: 100, default: 0 },
      startDate: { type: Date, default: null },
      endDate: { type: Date, default: null }
    },

    // Feature visibility toggles
    visibility: {
      hero: { type: Boolean, default: true },
      featuredProducts: { type: Boolean, default: true },
      offers: { type: Boolean, default: true },
      testimonials: { type: Boolean, default: true },
      categories: { type: Boolean, default: true }
    },

    // Featured categories (admin-curated list)
    featuredCategories: {
      type: [
        {
          name: { type: String, trim: true },
          image: { type: String, trim: true, default: '' },
          link: { type: String, trim: true, default: '' }, // empty = the shop filtered to this category
          key: { type: String, trim: true }
        }
      ],
      default: []
    },

    // Section headings and the order the sections appear in
    headings: {
      categories: { type: String, trim: true, default: 'Luxury Categories' },
      featuredProducts: { type: String, trim: true, default: 'Featured Selections' },
      offers: { type: String, trim: true, default: 'Exclusive Offers' },
      testimonials: { type: String, trim: true, default: 'Customer Reviews' }
    },
    sectionOrder: { type: [String], default: () => ['hero', 'categories', 'featuredProducts', 'offers', 'testimonials'] },

    // Hand-picked products for the featured row, in display order. Empty = automatic.
    featuredProductIds: { type: [String], default: [] },

    offerCards: {
      type: [
        {
          badge: { type: String, trim: true, default: '' },
          title: { type: String, trim: true, required: true },
          description: { type: String, trim: true, default: '' },
          image: { type: String, trim: true, default: '' },
          ctaText: { type: String, trim: true, default: '' },
          ctaLink: { type: String, trim: true, default: '' },
          isActive: { type: Boolean, default: true }
        }
      ],
      default: () => [
        { badge: 'Limited', title: 'Festive Gift Trunk', description: 'Curated 6-jar hamper in handcrafted rigid box.' },
        { badge: 'Best Value', title: 'Wellness Morning Combo', description: 'Almond + walnut + raisins bundle with 15% intro savings.' }
      ]
    },

    // Store-wide text shown on every product page (a product can override it)
    productDefaults: {
      deliveryInfo: {
        type: [String],
        default: () => [
          'Same-day dispatch for orders placed before 2 PM.',
          'Estimated delivery in 2-5 business days based on location.',
          'Secure, food-safe premium packaging for every order.'
        ]
      },
      storageInstructions: {
        type: [String],
        default: () => [
          'Store in a cool, dry place in an airtight container.',
          'Refrigerate after opening for longer freshness.',
          'Keep away from direct sunlight and moisture.'
        ]
      }
    },

    // Scheduled banners
    banners: { type: [bannerSchema], default: [] }
  },
  { timestamps: true }
);

// Virtual: compute currently active banners based on schedule
siteSettingsSchema.virtual('activeBanners').get(function computeActiveBanners() {
  const now = new Date();
  return this.banners.filter((b) => {
    if (!b.isActive) return false;
    if (b.startDate && now < b.startDate) return false;
    if (b.endDate && now > b.endDate) return false;
    return true;
  });
});

// Virtual: resolve whether sale is currently live (isActive + within date range)
siteSettingsSchema.virtual('isSaleLive').get(function computeIsSaleLive() {
  if (!this.sale.isActive) return false;
  const now = new Date();
  if (this.sale.startDate && now < this.sale.startDate) return false;
  if (this.sale.endDate && now > this.sale.endDate) return false;
  return true;
});

siteSettingsSchema.set('toJSON', { virtuals: true });
siteSettingsSchema.set('toObject', { virtuals: true });

siteSettingsSchema.plugin(realtimePlugin('site'));

const SiteSettings =
  mongoose.models.SiteSettings || mongoose.model('SiteSettings', siteSettingsSchema);

export default SiteSettings;
