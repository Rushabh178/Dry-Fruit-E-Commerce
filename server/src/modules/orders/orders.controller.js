import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import ordersService from './orders.service.js';

export const getOrdersStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Orders module initialized (MVC).' }));
});

export const listMyOrders = asyncHandler(async (req, res) => {
  const data = await ordersService.listByUser(req.user?.userId);
  return res.status(200).json(createApiResponse({ message: 'My orders fetched successfully.', data }));
});

export const listAdminOrders = asyncHandler(async (_req, res) => {
  const data = await ordersService.listForAdmin();
  return res.status(200).json(createApiResponse({ message: 'Admin orders fetched successfully.', data }));
});

export const getOrderById = asyncHandler(async (req, res) => {
  const data = await ordersService.getById(req.params.orderId, req.user);
  return res.status(200).json(createApiResponse({ message: 'Order details fetched successfully.', data }));
});

export const getOrderInvoice = asyncHandler(async (req, res) => {
  const data = await ordersService.generateInvoice(req.params.orderId, req.user);
  res.setHeader('Content-Type', data.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${data.fileName}"`);
  return res.status(200).send(data.content);
});

export const createOrder = asyncHandler(async (req, res) => {
  const data = await ordersService.create(req.body, req.user);
  return res.status(201).json(createApiResponse({ message: 'Order created successfully.', data }));
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const data = await ordersService.cancelOrder(req.params.orderId, req.user, req.body || {});
  const refundNote = data.refundOutcome === 'processed' ? ' Your refund has been issued to the original payment method.' : data.refundOutcome === 'pending' ? ' Your refund is being processed.' : '';
  return res.status(200).json(createApiResponse({ message: `Order cancelled successfully.${refundNote}`, data }));
});

export const cancelOrderDelivery = asyncHandler(async (req, res) => {
  const data = await ordersService.cancelDelivery(req.params.orderId, req.user, req.body || {});
  return res.status(200).json(createApiResponse({ message: 'Marked as not delivered. The order is cancelled and sent for refund review.', data }));
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const data = await ordersService.updateStatus(req.params.orderId, req.body, req.user);
  return res.status(200).json(createApiResponse({ message: 'Order status updated successfully.', data }));
});

export const getOrderTracking = asyncHandler(async (req, res) => {
  const data = await ordersService.getTracking(req.params.orderId, req.user);
  return res.status(200).json(createApiResponse({ message: 'Order tracking fetched successfully.', data }));
});

// ─── Delivery workflow ──────────────────────────────────────────────────────

export const assignOrderDelivery = asyncHandler(async (req, res) => {
  const data = await ordersService.assignDelivery(req.params.orderId, req.body, req.user);
  return res.status(200).json(createApiResponse({ message: 'Order assigned to delivery person.', data }));
});

export const broadcastOrderDelivery = asyncHandler(async (req, res) => {
  const data = await ordersService.broadcastDelivery(req.params.orderId);
  return res.status(200).json(createApiResponse({ message: 'All delivery staff have been notified.', data }));
});

export const acceptOrderDelivery = asyncHandler(async (req, res) => {
  const data = await ordersService.acceptDelivery(req.params.orderId, req.user);
  return res.status(200).json(createApiResponse({ message: 'You accepted this delivery.', data }));
});

export const listOpenDeliveryOffers = asyncHandler(async (_req, res) => {
  const data = await ordersService.listOpenDispatches();
  return res.status(200).json(createApiResponse({ message: 'Open delivery offers fetched.', data }));
});

export const listMyDeliveryTasks = asyncHandler(async (req, res) => {
  const data = await ordersService.listDeliveryTasks(req.user?.userId);
  return res.status(200).json(createApiResponse({ message: 'Delivery tasks fetched successfully.', data }));
});

export const startOrderDelivery = asyncHandler(async (req, res) => {
  const data = await ordersService.startDelivery(req.params.orderId, req.user);
  return res.status(200).json(createApiResponse({ message: 'Delivery started. Code sent to the customer.', data }));
});

export const completeOrderDelivery = asyncHandler(async (req, res) => {
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const data = await ordersService.completeDelivery(req.params.orderId, req.user, req.body || {}, req.file, baseUrl);
  return res.status(200).json(createApiResponse({ message: 'Order marked as delivered.', data }));
});

export const getStaffSummary = asyncHandler(async (req, res) => {
  const data = await ordersService.staffSummary(req.user);
  return res.status(200).json(createApiResponse({ message: 'Summary fetched successfully.', data }));
});
