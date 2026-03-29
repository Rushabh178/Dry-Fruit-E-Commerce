import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import couponsService from './coupons.service.js';

export const getCouponsStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Coupons module initialized (MVC).' }));
});

export const listCoupons = asyncHandler(async (_req, res) => {
  const data = await couponsService.listAvailable();
  return res.status(200).json(createApiResponse({ message: 'Available coupons fetched.', data }));
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const data = await couponsService.validateCoupon(req.body);
  return res.status(200).json(createApiResponse({ message: 'Coupon applied successfully.', data }));
});
