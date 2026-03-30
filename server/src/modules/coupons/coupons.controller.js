import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import couponsService from './coupons.service.js';

export const getCouponsStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Coupons module initialized (MVC).' }));
});

export const listCoupons = asyncHandler(async (_req, res) => {
  const data = await couponsService.listAdminCoupons();
  return res.status(200).json(createApiResponse({ message: 'Coupons fetched.', data }));
});

export const listVisibleCoupons = asyncHandler(async (req, res) => {
  const data = await couponsService.listVisibleCoupons(req.user);
  return res.status(200).json(createApiResponse({ message: 'Visible coupons fetched.', data }));
});

export const createCoupon = asyncHandler(async (req, res) => {
  const data = await couponsService.createCoupon(req.body);
  return res.status(201).json(createApiResponse({ message: 'Coupon created successfully.', data }));
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const data = await couponsService.updateCoupon(req.params.couponId, req.body);
  return res.status(200).json(createApiResponse({ message: 'Coupon updated successfully.', data }));
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const data = await couponsService.deleteCoupon(req.params.couponId);
  return res.status(200).json(createApiResponse({ message: 'Coupon deleted successfully.', data }));
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const data = await couponsService.validateCoupon(req.body, req.user);
  return res.status(200).json(createApiResponse({ message: 'Coupon applied successfully.', data }));
});
