import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import {
  createOrder,
  getOrderById,
  getOrderTracking,
  getOrdersStatus,
  listMyOrders,
  updateOrderStatus
} from './orders.controller.js';
import { ordersValidation } from './orders.validation.js';

const ordersRoutes = Router();

ordersRoutes.get('/status', getOrdersStatus);
ordersRoutes.get('/me', protect, listMyOrders);
ordersRoutes.get('/:orderId', protect, getOrderById);
ordersRoutes.get('/:orderId/tracking', getOrderTracking);
ordersRoutes.post('/', protect, ordersValidation.create, createOrder);
ordersRoutes.patch('/:orderId/status', protect, adminOnly, ordersValidation.updateStatus, updateOrderStatus);

export default ordersRoutes;
