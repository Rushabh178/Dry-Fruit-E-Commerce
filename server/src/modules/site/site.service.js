import SiteSettings from './site.model.js';
import { cleanCategories, cleanFeaturedIds, cleanOfferCards, cleanSectionOrder, safeLink } from './site.layout.js';
import { deleteCloudinaryImage, uploadImageBuffer } from '../../utils/cloudinary.js';

async function uploadSiteImage(file, folder) {
  const result = await uploadImageBuffer({ buffer: file.buffer, originalName: file.originalname, mimetype: file.mimetype, folder });
  return { url: result.secureUrl, publicId: result.publicId };
}

const SINGLETON_KEY = 'main';

/**
 * Return or create the singleton settings document.
 */
async function getOrCreate() {
  let doc = await SiteSettings.findOne({ key: SINGLETON_KEY });
  if (!doc) {
    doc = await SiteSettings.create({ key: SINGLETON_KEY });
  }
  return doc;
}

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (s === 'true') return true;
  if (s === 'false') return false;
  return undefined;
}

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const siteService = {
  /**
   * GET /api/v1/site/homepage
   * Public endpoint — returns full settings with computed virtuals.
   */
  async getHomepage() {
    const doc = await getOrCreate();
    return doc.toJSON();
  },

  // ─── Product page defaults ────────────────────────────────────────────────

  async updateProductDefaults(payload) {
    const doc = await getOrCreate();
    const clean = (value) =>
      (Array.isArray(value) ? value : String(value || '').split('\n'))
        .map((line) => String(line || '').trim())
        .filter(Boolean)
        .slice(0, 12);
    if (payload.deliveryInfo !== undefined) doc.productDefaults.deliveryInfo = clean(payload.deliveryInfo);
    if (payload.storageInstructions !== undefined) doc.productDefaults.storageInstructions = clean(payload.storageInstructions);
    doc.markModified('productDefaults');
    await doc.save();
    return doc.toJSON().productDefaults;
  },

  // ─── Hero ─────────────────────────────────────────────────────────────────

  async updateHero(payload, file) {
    const doc = await getOrCreate();

    if (payload.title !== undefined) doc.hero.title = String(payload.title).trim();
    if (payload.subtitle !== undefined) doc.hero.subtitle = String(payload.subtitle).trim();
    if (payload.ctaText !== undefined) doc.hero.ctaText = String(payload.ctaText).trim();
    if (payload.secondaryCtaText !== undefined)
      doc.hero.secondaryCtaText = String(payload.secondaryCtaText).trim();
    if (payload.eyebrow !== undefined) doc.hero.eyebrow = String(payload.eyebrow).trim().slice(0, 60);
    if (payload.ctaLink !== undefined) doc.hero.ctaLink = safeLink(payload.ctaLink, 'Main button link');
    if (payload.secondaryCtaLink !== undefined) doc.hero.secondaryCtaLink = safeLink(payload.secondaryCtaLink, 'Second button link');
    if (parseBool(payload.removeImage) && !file) {
      if (doc.hero.imagePublicId) await deleteCloudinaryImage(doc.hero.imagePublicId).catch(() => null);
      doc.hero.image = '';
      doc.hero.imagePublicId = '';
    }

    if (file) {
      if (doc.hero.imagePublicId) {
        await deleteCloudinaryImage(doc.hero.imagePublicId).catch(() => null);
      }
      const uploaded = await uploadSiteImage(file, 'site/hero');
      doc.hero.image = uploaded.url;
      doc.hero.imagePublicId = uploaded.publicId;
    }

    doc.markModified('hero');
    await doc.save();
    return doc.toJSON();
  },

  // ─── Sale ─────────────────────────────────────────────────────────────────

  async updateSale(payload) {
    const doc = await getOrCreate();

    const isActive = parseBool(payload.isActive);
    if (isActive !== undefined) doc.sale.isActive = isActive;
    if (payload.title !== undefined) doc.sale.title = String(payload.title).trim();
    if (payload.discount !== undefined) {
      const d = Number(payload.discount);
      if (Number.isFinite(d) && d >= 0 && d <= 100) doc.sale.discount = d;
    }
    doc.sale.startDate = parseDate(payload.startDate) ?? doc.sale.startDate;
    doc.sale.endDate = parseDate(payload.endDate) ?? doc.sale.endDate;

    doc.markModified('sale');
    await doc.save();
    return doc.toJSON();
  },

  // ─── Visibility ───────────────────────────────────────────────────────────

  async updateVisibility(payload) {
    const doc = await getOrCreate();
    const fields = ['hero', 'featuredProducts', 'offers', 'testimonials', 'categories'];

    for (const field of fields) {
      const val = parseBool(payload[field]);
      if (val !== undefined) doc.visibility[field] = val;
    }

    doc.markModified('visibility');
    await doc.save();
    return doc.toJSON();
  },

  // ─── Homepage layout (order, headings, featured products, offers, categories) ──

  async updateLayout(payload = {}) {
    // Clean everything before touching the document, so a bad value saves nothing.
    const patch = {};
    if (payload.sectionOrder !== undefined) patch.sectionOrder = cleanSectionOrder(payload.sectionOrder);
    if (payload.featuredProductIds !== undefined) patch.featuredProductIds = cleanFeaturedIds(payload.featuredProductIds);
    if (payload.offerCards !== undefined) patch.offerCards = cleanOfferCards(payload.offerCards);
    if (payload.featuredCategories !== undefined) patch.featuredCategories = cleanCategories(payload.featuredCategories);

    const doc = await getOrCreate();
    for (const [key, value] of Object.entries(patch)) doc[key] = value;
    for (const [key, value] of Object.entries(payload.headings || {})) {
      const title = String(value ?? '').trim().slice(0, 60);
      if (['categories', 'featuredProducts', 'offers', 'testimonials'].includes(key) && title) doc.headings[key] = title;
    }
    await doc.save();
    return doc.toJSON();
  },

  async uploadImage(file) {
    if (!file) throw Object.assign(new Error('Choose an image to upload.'), { statusCode: 400 });
    const uploaded = await uploadSiteImage(file, 'site/home');
    return { url: uploaded.url };
  },

  // ─── Featured categories ──────────────────────────────────────────────────

  async updateFeaturedCategories(categories) {
    const doc = await getOrCreate();
    if (!Array.isArray(categories)) {
      const error = new Error('categories must be an array.');
      error.statusCode = 400;
      throw error;
    }
    doc.featuredCategories = categories.map((c) => ({
      name: String(c.name || '').trim(),
      image: String(c.image || '').trim(),
      key: String(c.key || c.name || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, '-')
    }));
    await doc.save();
    return doc.toJSON();
  },

  // ─── Banners ──────────────────────────────────────────────────────────────

  async listBanners() {
    const doc = await getOrCreate();
    return doc.banners;
  },

  async addBanner(payload, file) {
    const doc = await getOrCreate();
    const banner = {
      title: String(payload.title || '').trim(),
      subtitle: String(payload.subtitle || '').trim(),
      ctaText: String(payload.ctaText || 'Shop Now').trim(),
      ctaLink: String(payload.ctaLink || '/products').trim(),
      isActive: parseBool(payload.isActive) ?? false,
      startDate: parseDate(payload.startDate),
      endDate: parseDate(payload.endDate),
      image: '',
      imagePublicId: ''
    };

    if (file) {
      const uploaded = await uploadSiteImage(file, 'site/banners');
      banner.image = uploaded.url;
      banner.imagePublicId = uploaded.publicId;
    }

    doc.banners.push(banner);
    await doc.save();
    return doc.toJSON();
  },

  async updateBanner(bannerId, payload, file) {
    const doc = await getOrCreate();
    const banner = doc.banners.id(bannerId);
    if (!banner) {
      const error = new Error('Banner not found.');
      error.statusCode = 404;
      throw error;
    }

    if (payload.title !== undefined) banner.title = String(payload.title).trim();
    if (payload.subtitle !== undefined) banner.subtitle = String(payload.subtitle).trim();
    if (payload.ctaText !== undefined) banner.ctaText = String(payload.ctaText).trim();
    if (payload.ctaLink !== undefined) banner.ctaLink = String(payload.ctaLink).trim();
    const isActive = parseBool(payload.isActive);
    if (isActive !== undefined) banner.isActive = isActive;
    if (payload.startDate !== undefined) banner.startDate = parseDate(payload.startDate);
    if (payload.endDate !== undefined) banner.endDate = parseDate(payload.endDate);

    if (file) {
      if (banner.imagePublicId) {
        await deleteCloudinaryImage(banner.imagePublicId).catch(() => null);
      }
      const uploaded = await uploadSiteImage(file, 'site/banners');
      banner.image = uploaded.url;
      banner.imagePublicId = uploaded.publicId;
    }

    await doc.save();
    return doc.toJSON();
  },

  async deleteBanner(bannerId) {
    const doc = await getOrCreate();
    const banner = doc.banners.id(bannerId);
    if (!banner) {
      const error = new Error('Banner not found.');
      error.statusCode = 404;
      throw error;
    }
    if (banner.imagePublicId) {
      await deleteCloudinaryImage(banner.imagePublicId).catch(() => null);
    }
    banner.deleteOne();
    await doc.save();
    return { deleted: true };
  }
};

export default siteService;
