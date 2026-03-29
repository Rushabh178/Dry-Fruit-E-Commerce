import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct
} from './products.controller.js';
import { productsValidation } from './products.validation.js';

const productsRoutes = Router();

productsRoutes.get('/', listProducts);
productsRoutes.get('/:productId', getProductById);
productsRoutes.post('/', protect, adminOnly, productsValidation.create, createProduct);
productsRoutes.put('/:productId', protect, adminOnly, productsValidation.update, updateProduct);
productsRoutes.delete('/:productId', protect, adminOnly, deleteProduct);

export default productsRoutes;
