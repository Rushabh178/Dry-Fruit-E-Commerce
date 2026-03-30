import mongoose from 'mongoose';
import Product from '../products/products.model.js';
import Wishlist from './wishlist.model.js';

function createBadRequest(message, details = null) {
  const error = new Error(message);
  error.statusCode = 400;
  error.details = details;
  return error;
}

function createNotFound(message) {
  const error = new Error(message);
  error.statusCode = 404;
  return error;
}

function assertValidObjectId(productId) {
  if (!mongoose.isValidObjectId(productId)) {
    throw createBadRequest('Invalid product id.');
  }
}

async function buildWishlistResponse(userId) {
  const wishlist = await Wishlist.findOne({ user: userId })
    .populate({
      path: 'products',
      select: 'name price discount stock image category description rating reviewsCount featured createdAt updatedAt'
    })
    .lean();

  return {
    user: userId,
    products: wishlist?.products || [],
    count: wishlist?.products?.length || 0,
    updatedAt: wishlist?.updatedAt || null
  };
}

const wishlistService = {
  async getByUser(userId) {
    return buildWishlistResponse(userId);
  },

  async addProduct(userId, productId) {
    assertValidObjectId(productId);

    const productExists = await Product.exists({ _id: productId });
    if (!productExists) {
      throw createNotFound('Product not found.');
    }

    await Wishlist.findOneAndUpdate(
      { user: userId },
      {
        $setOnInsert: { user: userId },
        $addToSet: { products: productId }
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true
      }
    );

    return buildWishlistResponse(userId);
  },

  async removeProduct(userId, productId) {
    assertValidObjectId(productId);

    await Wishlist.findOneAndUpdate(
      { user: userId },
      { $pull: { products: productId } },
      { new: true }
    );

    return buildWishlistResponse(userId);
  }
};

export default wishlistService;