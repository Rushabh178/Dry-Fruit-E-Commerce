import { Router } from 'express';
import { deliveryOnly, protect, requirePermission, staffOrDelivery } from '../../middlewares/auth.middleware.js';
import { uploadDeliveryProof } from '../../middlewares/upload.middleware.js';
import {
  acceptOrderDelivery,
  assignOrderDelivery,
  broadcastOrderDelivery,
  listOpenDeliveryOffers,
  cancelMyOrder,
  cancelOrderDelivery,
  completeOrderDelivery,
  getStaffSummary,
  listMyDeliveryTasks,
  startOrderDelivery,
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
ordersRoutes.get('/admin/all', protect, requirePermission('orders.view'), listAdminOrders);
ordersRoutes.get('/staff/summary', protect, staffOrDelivery, getStaffSummary);
ordersRoutes.get('/delivery/open', protect, deliveryOnly, requirePermission('delivery.view'), listOpenDeliveryOffers);
ordersRoutes.get('/delivery/mine', protect, deliveryOnly, requirePermission('delivery.view'), listMyDeliveryTasks);
ordersRoutes.get('/:orderId/invoice', protect, getOrderInvoice);
ordersRoutes.get('/:orderId/tracking', protect, getOrderTracking);
ordersRoutes.get('/:orderId', protect, getOrderById);
ordersRoutes.post('/:orderId/cancel', protect, cancelMyOrder);
ordersRoutes.post('/', protect, ordersValidation.create, createOrder);
ordersRoutes.patch('/:orderId/status', protect, requirePermission('orders.update_status'), ordersValidation.updateStatus, updateOrderStatus);
ordersRoutes.post('/:orderId/assign', protect, requirePermission('orders.assign'), assignOrderDelivery);
ordersRoutes.post('/:orderId/dispatch', protect, requirePermission('orders.assign'), broadcastOrderDelivery);
ordersRoutes.post('/:orderId/delivery/accept', protect, deliveryOnly, requirePermission('delivery.accept'), acceptOrderDelivery);
ordersRoutes.post('/:orderId/delivery/start', protect, deliveryOnly, requirePermission('delivery.complete'), startOrderDelivery);
ordersRoutes.post('/:orderId/delivery/cancel', protect, deliveryOnly, requirePermission('delivery.complete'), cancelOrderDelivery);
ordersRoutes.post('/:orderId/delivery/complete', protect, deliveryOnly, requirePermission('delivery.complete'), uploadDeliveryProof, completeOrderDelivery);

export default ordersRoutes;
