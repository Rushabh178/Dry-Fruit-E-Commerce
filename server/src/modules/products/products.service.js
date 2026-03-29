import mongoose from 'mongoose';
import Product from './products.model.js';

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
    'category',
    'description',
    'rating',
    'reviewsCount',
    'featured'
  ];

  return Object.fromEntries(Object.entries(payload).filter(([key]) => allowedFields.includes(key)));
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

  async create(payload) {
    const product = await Product.create(payload);
    return product.toObject();
  },

  async update(id, payload) {
    ensureObjectId(id);

    const update = sanitizeUpdatePayload(payload);
    if (Object.keys(update).length === 0) {
      const error = new Error('No valid fields provided for update.');
      error.statusCode = 400;
      throw error;
    }

    const product = await Product.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true
    }).lean();

    if (!product) {
      const error = new Error('Product not found.');
      error.statusCode = 404;
      throw error;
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
  }
};

export default productsService;
