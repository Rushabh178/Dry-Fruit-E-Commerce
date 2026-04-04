import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import productsService from './products.service.js';

export const getProductsStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Products module initialized (MVC).' }));
});

export const listProducts = asyncHandler(async (_req, res) => {
  const data = await productsService.list();
  return res.status(200).json(createApiResponse({ message: 'Products fetched successfully.', data }));
});

export const getProductById = asyncHandler(async (req, res) => {
  const data = await productsService.getById(req.params.productId);
  return res.status(200).json(createApiResponse({ message: 'Product fetched successfully.', data }));
});

export const createProduct = asyncHandler(async (req, res) => {
  const data = await productsService.create(req.body, req.file);
  return res.status(201).json(createApiResponse({ message: 'Product created successfully.', data }));
});

export const updateProduct = asyncHandler(async (req, res) => {
  const data = await productsService.update(req.params.productId, req.body, req.file);
  return res.status(200).json(createApiResponse({ message: 'Product updated successfully.', data }));
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const data = await productsService.remove(req.params.productId);
  return res.status(200).json(createApiResponse({ message: 'Product deleted successfully.', data }));
});

export const listProductReviews = asyncHandler(async (req, res) => {
  const data = await productsService.listReviews(req.params.productId);
  return res.status(200).json(createApiResponse({ message: 'Product reviews fetched successfully.', data }));
});

export const upsertProductReview = asyncHandler(async (req, res) => {
  const data = await productsService.upsertReview(req.params.productId, req.user, req.body);
  return res.status(200).json(createApiResponse({ message: 'Review saved successfully.', data }));
});

export const getTopReviews = asyncHandler(async (req, res) => {
  const limit = Number(req.query.limit) || 12;
  const data = await productsService.getTopReviews(limit);
  return res.status(200).json(createApiResponse({ message: 'Top reviews fetched successfully.', data }));
});

export const listAllReviewsAdmin = asyncHandler(async (_req, res) => {
  const data = await productsService.listAllReviewsAdmin();
  return res.status(200).json(createApiResponse({ message: 'All reviews fetched successfully.', data }));
});

export const updateReview = asyncHandler(async (req, res) => {
  const { productId, reviewId } = req.params;
  const data = await productsService.updateReview(productId, reviewId, req.body);
  return res.status(200).json(createApiResponse({ message: 'Review updated successfully.', data }));
});
