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
    'featured'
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
    image: payload.image?.trim(),
    imagePublicId: payload.imagePublicId?.trim()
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
        originalName: file.originalname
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
        originalName: file.originalname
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
      reviews: (product.reviews || []).map((review) => ({
        id: String(review._id),
        userId: String(review.userId),
        userName: review.userName,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt
      }))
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

    const totalRatings = product.reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0);
    product.reviewsCount = product.reviews.length;
    product.rating = product.reviewsCount > 0 ? Number((totalRatings / product.reviewsCount).toFixed(2)) : 0;

    await product.save();

    return {
      productId: String(product._id),
      rating: product.rating,
      reviewsCount: product.reviewsCount
    };
  }
};

export default productsService;
