import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import wishlistService from './wishlist.service.js';

export const getWishlist = asyncHandler(async (req, res) => {
  const data = await wishlistService.getByUser(req.user.userId);
  return res.status(200).json(createApiResponse({ message: 'Wishlist fetched successfully.', data }));
});

export const addToWishlist = asyncHandler(async (req, res) => {
  const data = await wishlistService.addProduct(req.user.userId, req.body.productId);
  return res.status(200).json(createApiResponse({ message: 'Product added to wishlist.', data }));
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
  const data = await wishlistService.removeProduct(req.user.userId, req.params.id);
  return res.status(200).json(createApiResponse({ message: 'Product removed from wishlist.', data }));
});