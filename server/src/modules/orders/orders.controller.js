import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import ordersService from './orders.service.js';

export const getOrdersStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Orders module initialized (MVC).' }));
});

export const listMyOrders = asyncHandler(async (req, res) => {
  const data = await ordersService.listByUser(req.user?.userId);
  return res.status(200).json(createApiResponse({ message: 'My orders list scaffold ready.', data }));
});

export const getOrderById = asyncHandler(async (req, res) => {
  const data = await ordersService.getById(req.params.orderId);
  return res.status(200).json(createApiResponse({ message: 'Order details scaffold ready.', data }));
});

export const createOrder = asyncHandler(async (req, res) => {
  const data = await ordersService.create(req.body, req.user);
  return res.status(201).json(createApiResponse({ message: 'Create order scaffold ready.', data }));
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const data = await ordersService.updateStatus(req.params.orderId, req.body);
  return res.status(200).json(createApiResponse({ message: 'Update order status scaffold ready.', data }));
});

export const getOrderTracking = asyncHandler(async (req, res) => {
  const data = await ordersService.getTracking(req.params.orderId);
  return res.status(200).json(createApiResponse({ message: 'Order tracking fetched successfully.', data }));
});
