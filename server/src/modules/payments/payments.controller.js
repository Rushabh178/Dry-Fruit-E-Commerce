import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import paymentsService from './payments.service.js';

export const getPaymentsStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Payments module ready.' }));
});

export const getPaymentFeeRules = asyncHandler(async (_req, res) => {
  const data = paymentsService.getFeeRules();
  return res.status(200).json(createApiResponse({ message: 'Payment fee rules fetched.', data }));
});

export const listMyPayments = asyncHandler(async (req, res) => {
  const data = await paymentsService.listByUser(req.user?.userId);
  return res.status(200).json(createApiResponse({ message: 'Payments retrieved.', data }));
});

export const createPaymentIntent = asyncHandler(async (req, res) => {
  const data = await paymentsService.createIntent(req.body, req.user);
  return res.status(201).json(createApiResponse({ message: 'Razorpay order created.', data }));
});

export const taxPreview = asyncHandler(async (req, res) => {
  const data = await paymentsService.taxPreview(req.body);
  return res.status(200).json(createApiResponse({ message: 'GST worked out.', data }));
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const data = await paymentsService.verify(req.body, req.user);
  return res.status(200).json(createApiResponse({ message: 'Payment verified.', data }));
});

export const paymentFailure = asyncHandler(async (req, res) => {
  const data = await paymentsService.recordFailure(req.body);
  return res.status(200).json(createApiResponse({ message: 'Payment failure recorded.', data }));
});

export const requestRefund = asyncHandler(async (req, res) => {
  const data = await paymentsService.requestRefund(req.params.orderId, req.user, req.body);
  return res.status(200).json(createApiResponse({ message: 'Refund request submitted.', data }));
});
