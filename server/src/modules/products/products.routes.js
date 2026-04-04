import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import { uploadProductImage } from '../../middlewares/upload.middleware.js';
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProductReviews,
  listProducts,
  upsertProductReview,
  updateProduct,
  getTopReviews,
  listAllReviewsAdmin,
  updateReview,
} from './products.controller.js';
import { productReviewsValidation, productsValidation } from './products.validation.js';

const productsRoutes = Router();

productsRoutes.get('/', listProducts);
productsRoutes.get('/:productId/reviews', listProductReviews);
productsRoutes.post('/:productId/reviews', protect, productReviewsValidation.upsert, upsertProductReview);
productsRoutes.get('/reviews/top', getTopReviews);
productsRoutes.get('/reviews/admin', protect, adminOnly, listAllReviewsAdmin);
productsRoutes.patch('/:productId/reviews/:reviewId', protect, adminOnly, updateReview);
productsRoutes.get('/:productId', getProductById);
productsRoutes.post('/', protect, adminOnly, uploadProductImage, productsValidation.create, createProduct);
productsRoutes.put('/:productId', protect, adminOnly, uploadProductImage, productsValidation.update, updateProduct);
productsRoutes.delete('/:productId', protect, adminOnly, deleteProduct);

export default productsRoutes;
