import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import {
  cancelMyOrder,
  createOrder,
  getOrderById,
  getOrderInvoice,
  getOrderTracking,
  getOrdersStatus,
  listAdminOrders,
  listMyOrders,
  updateOrderStatus
} from './orders.controller.js';
import { ordersValidation } from './orders.validation.js';

const ordersRoutes = Router();

ordersRoutes.get('/status', getOrdersStatus);
ordersRoutes.get('/me', protect, listMyOrders);
ordersRoutes.get('/admin/all', protect, adminOnly, listAdminOrders);
ordersRoutes.get('/:orderId/invoice', protect, getOrderInvoice);
ordersRoutes.get('/:orderId/tracking', protect, getOrderTracking);
ordersRoutes.get('/:orderId', protect, getOrderById);
ordersRoutes.post('/:orderId/cancel', protect, cancelMyOrder);
ordersRoutes.post('/', protect, ordersValidation.create, createOrder);
ordersRoutes.patch('/:orderId/status', protect, adminOnly, ordersValidation.updateStatus, updateOrderStatus);

export default ordersRoutes;
