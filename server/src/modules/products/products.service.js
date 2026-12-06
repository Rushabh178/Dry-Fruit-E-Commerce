import mongoose from 'mongoose';
import Product from './products.model.js';
import { deleteCloudinaryImage, extractCloudinaryPublicId, uploadImageBuffer } from '../../utils/cloudinary.js';

function ensureObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error('Invalid product id.');
    error.statusCode = 400;
    throw error;
  }
}

function sanitizeUpdatePayload(payload) {
  const allowedFields = [
    'name',
    'price',
    'discount',
    'stock',
    'image',
    'imagePublicId',
    'category',
    'description',
    'rating',
    'reviewsCount',
    'featured',
    'showStock',
    'showStockBelow',
    'gstRate',
    'hsnCode',
    'variants',
    'benefits',
    'storageInstructions',
    'deliveryInfo'
  ];

  return Object.fromEntries(Object.entries(payload).filter(([key]) => allowedFields.includes(key)));
}

function parseNumberField(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    const error = new Error(`${fieldName} must be a valid number.`);
    error.statusCode = 400;
    throw error;
  }

  return parsed;
}

function parseBooleanField(value, fieldName) {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();
  if (normalized === 'true') {
    return true;
  }
  if (normalized === 'false') {
    return false;
  }

  const error = new Error(`${fieldName} must be a boolean.`);
  error.statusCode = 400;
  throw error;
}

function parseVariants(raw) {
  if (raw === undefined) return undefined;
  let arr;
  try {
    arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    const error = new Error('variants must be a valid JSON array.');
    error.statusCode = 400;
    throw error;
  }
  if (!Array.isArray(arr)) return [];
  return arr.map((v) => ({
    weight: String(v.weight || '').trim(),
    price: parseNumberField(v.price, 'variant.price'),
    stock: parseNumberField(v.stock ?? 0, 'variant.stock')
  }));
}

/** Accepts a JSON array or newline-separated text; returns trimmed, non-empty lines. */
function parseLines(raw) {
  if (raw === undefined) return undefined;
  let list = raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      list = Array.isArray(parsed) ? parsed : raw.split('\n');
    } catch {
      list = raw.split('\n');
    }
  }
  if (!Array.isArray(list)) return [];
  return list.map((line) => String(line || '').trim()).filter(Boolean).slice(0, 12);
}

function normalizeProductPayload(payload, { partial = false } = {}) {
  const normalized = {
    name: payload.name?.trim(),
    price: parseNumberField(payload.price, 'price'),
    discount: parseNumberField(payload.discount, 'discount'),
    stock: parseNumberField(payload.stock, 'stock'),
    category: payload.category?.trim(),
    description: payload.description?.trim(),
    rating: parseNumberField(payload.rating, 'rating'),
    reviewsCount: parseNumberField(payload.reviewsCount, 'reviewsCount'),
    featured: parseBooleanField(payload.featured, 'featured'),
    showStock: parseBooleanField(payload.showStock, 'showStock'),
    showStockBelow: parseNumberField(payload.showStockBelow, 'showStockBelow'),
    gstRate: payload.gstRate === '' || payload.gstRate === null ? null : parseNumberField(payload.gstRate, 'gstRate'),
    hsnCode: payload.hsnCode === undefined ? undefined : String(payload.hsnCode).trim(),
    image: payload.image?.trim(),
    imagePublicId: payload.imagePublicId?.trim(),
    variants: parseVariants(payload.variants),
    benefits: parseLines(payload.benefits),
    storageInstructions: parseLines(payload.storageInstructions),
    deliveryInfo: parseLines(payload.deliveryInfo)
  };

  if (partial) {
    return Object.fromEntries(Object.entries(normalized).filter(([, value]) => value !== undefined));
  }

  return normalized;
}

const productsService = {
  async list() {
    return Product.find().sort({ createdAt: -1 }).lean();
  },

  async getById(id) {
    ensureObjectId(id);
    const product = await Product.findById(id).lean();

    if (!product) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    return product;
  },

  async create(payload, file) {
    const normalizedPayload = normalizeProductPayload(payload || {});

    if (file) {
      const uploaded = await uploadImageBuffer({
        buffer: file.buffer,
        originalName: file.originalname,
        mimetype: file.mimetype
      });

      normalizedPayload.image = uploaded.secureUrl;
      normalizedPayload.imagePublicId = uploaded.publicId;
    }

    const product = await Product.create(normalizedPayload);
    return product.toObject();
  },

  async update(id, payload, file) {
    ensureObjectId(id);

    const existingProduct = await Product.findById(id).lean();
    if (!existingProduct) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    const normalizedPayload = normalizeProductPayload(payload || {}, { partial: true });
    const update = sanitizeUpdatePayload(normalizedPayload);

    let oldPublicIdToDelete = '';
    if (file) {
      const uploaded = await uploadImageBuffer({
        buffer: file.buffer,
        originalName: file.originalname,
        mimetype: file.mimetype
      });

      update.image = uploaded.secureUrl;
      update.imagePublicId = uploaded.publicId;
      oldPublicIdToDelete =
        existingProduct.imagePublicId || extractCloudinaryPublicId(existingProduct.image);
    }

    if (Object.keys(update).length === 0) {
      const error = new Error('No valid fields provided for update.');
      error.statusCode = 400;
      throw error;
    }

    const product = await Product.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true
    }).lean();

    if (file && oldPublicIdToDelete && oldPublicIdToDelete !== update.imagePublicId) {
      try {
        await deleteCloudinaryImage(oldPublicIdToDelete);
      } catch (_error) {
        // Continue even if old image cleanup fails.
      }
    }

    return product;
  },

  async remove(id) {
    ensureObjectId(id);

    const deletedProduct = await Product.findByIdAndDelete(id).lean();
    if (!deletedProduct) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    const publicIdToDelete =
      deletedProduct.imagePublicId || extractCloudinaryPublicId(deletedProduct.image);

    if (publicIdToDelete) {
      try {
        await deleteCloudinaryImage(publicIdToDelete);
      } catch (_error) {
        // Preserve product deletion success even if remote asset cleanup fails.
      }
    }

    return {
      id,
      deleted: true
    };
  },

  async listReviews(productId) {
    ensureObjectId(productId);

    const product = await Product.findById(productId).select('reviews rating reviewsCount').lean();
    if (!product) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    return {
      rating: Number(product.rating || 0),
      reviewsCount: Number(product.reviewsCount || 0),
      reviews: (product.reviews || [])
        .filter((review) => review.status !== 'hidden')
        .map((review) => ({
          id: String(review._id),
          userId: String(review.userId),
          userName: review.userName,
          rating: review.rating,
          comment: review.comment,
          featured: review.featured || false,
          createdAt: review.createdAt,
          updatedAt: review.updatedAt
        }))
    };
  },

  async getTopReviews(limit = 12) {
    const safeLimit = Math.max(1, Math.min(Number(limit) || 12, 50));
    const products = await Product.find({ 'reviews.0': { $exists: true } })
      .select('_id name image reviews')
      .lean();

    const results = [];
    for (const product of products) {
      for (const review of product.reviews || []) {
        if (review.status !== 'hidden') {
          results.push({
            id: String(review._id),
            userId: String(review.userId),
            userName: review.userName,
            rating: review.rating,
            comment: review.comment,
            featured: review.featured || false,
            createdAt: review.createdAt,
            productId: String(product._id),
            productName: product.name,
            productImage: product.image
          });
        }
      }
    }

    return results
      .sort((a, b) => b.rating - a.rating || (b.featured ? 1 : 0) - (a.featured ? 1 : 0))
      .slice(0, safeLimit);
  },

  async listAllReviewsAdmin() {
    const products = await Product.find({ 'reviews.0': { $exists: true } })
      .select('_id name image reviews')
      .lean();

    const results = [];
    for (const product of products) {
      for (const review of product.reviews || []) {
        results.push({
          id: String(review._id),
          reviewId: String(review._id),
          productId: String(product._id),
          productName: product.name,
          productImage: product.image,
          userId: String(review.userId),
          userName: review.userName,
          rating: review.rating,
          comment: review.comment,
          status: review.status === 'hidden' ? 'hidden' : 'approved',
          featured: review.featured || false,
          createdAt: review.createdAt
        });
      }
    }

    return results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  async updateReview(productId, reviewId, payload) {
    ensureObjectId(productId);
    ensureObjectId(reviewId);

    const product = await Product.findById(productId);
    if (!product) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    const review = product.reviews.id(reviewId);
    if (!review) {
      const error = new Error('Review not found.');
      error.statusCode = 404;
      throw error;
    }

    if (payload.status !== undefined) {
      review.status = payload.status;
      if (payload.status === 'hidden') {
        review.featured = false;
      }
    }

    if (payload.featured !== undefined) {
      review.featured = payload.featured;
      // Featuring a review makes sure it is visible
      if (payload.featured === true) {
        review.status = 'approved';
      }
    }

    const approvedReviews = product.reviews.filter((r) => r.status !== 'hidden');
    const totalRatings = approvedReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
    product.reviewsCount = approvedReviews.length;
    product.rating =
      product.reviewsCount > 0 ? Number((totalRatings / product.reviewsCount).toFixed(2)) : 0;

    await product.save();

    return {
      id: String(review._id),
      productId: String(product._id),
      productName: product.name,
      status: review.status,
      featured: review.featured
    };
  },

  async upsertReview(productId, user, payload) {
    ensureObjectId(productId);

    if (!user?.userId) {
      const error = new Error('Authentication required.');
      error.statusCode = 401;
      throw error;
    }

    const product = await Product.findById(productId);
    if (!product) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
    }

    const rating = Number(payload.rating);
    const comment = String(payload.comment || '').trim();
    const existing = product.reviews.find((review) => String(review.userId) === String(user.userId));

    if (existing) {
      existing.rating = rating;
      existing.comment = comment;
      existing.userName = user.name || user.fullName || existing.userName;
    } else {
      product.reviews.push({
        userId: user.userId,
        userName: user.name || user.fullName || 'User',
        rating,
        comment
      });
    }

    const approvedReviews = product.reviews.filter((review) => review.status !== 'hidden');
    const totalRatings = approvedReviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
    product.reviewsCount = approvedReviews.length;
    product.rating =
      product.reviewsCount > 0 ? Number((totalRatings / product.reviewsCount).toFixed(2)) : 0;

    await product.save();

    return {
      productId: String(product._id),
      rating: product.rating,
      reviewsCount: product.reviewsCount
    };
  }
};

export default productsService;
