import { Router } from 'express';
import { protect, requirePermission } from '../../middlewares/auth.middleware.js';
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
productsRoutes.get('/reviews/admin', protect, requirePermission('reviews.view'), listAllReviewsAdmin);
productsRoutes.patch('/:productId/reviews/:reviewId', protect, requirePermission('reviews.moderate'), updateReview);
productsRoutes.get('/:productId', getProductById);
productsRoutes.post('/', protect, requirePermission('products.create'), uploadProductImage, productsValidation.create, createProduct);
// Staff with only 'inventory.update' (not 'products.edit') may change stock levels only.
function limitInventoryManagerEdits(req, _res, next) {
  const canEditAll = req.access?.unrestricted || req.access?.permissions?.includes('products.edit');
  if (!canEditAll) {
    const { stock, variants } = req.body || {};
    req.body = {};
    if (stock !== undefined) req.body.stock = stock;
    if (variants !== undefined) req.body.variants = variants;
    req.file = undefined;
  }
  return next();
}

productsRoutes.put(
  '/:productId',
  protect,
  requirePermission('products.edit', 'inventory.update'),
  uploadProductImage,
  limitInventoryManagerEdits,
  productsValidation.update,
  updateProduct
);
productsRoutes.delete('/:productId', protect, requirePermission('products.delete'), deleteProduct);

export default productsRoutes;
