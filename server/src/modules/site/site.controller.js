import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import siteService from './site.service.js';

// ─── Public ────────────────────────────────────────────────────────────────

export const getHomepage = asyncHandler(async (_req, res) => {
  const data = await siteService.getHomepage();
  return res.status(200).json(createApiResponse({ message: 'Homepage settings fetched.', data }));
});

export const updateProductDefaults = asyncHandler(async (req, res) => {
  const data = await siteService.updateProductDefaults(req.body || {});
  return res.status(200).json(createApiResponse({ message: 'Product page defaults updated.', data }));
});

// ─── Admin: Hero ───────────────────────────────────────────────────────────

export const updateHero = asyncHandler(async (req, res) => {
  const data = await siteService.updateHero(req.body, req.file || null);
  return res.status(200).json(createApiResponse({ message: 'Hero settings updated.', data }));
});

// ─── Admin: Sale ───────────────────────────────────────────────────────────

export const getSale = asyncHandler(async (_req, res) => {
  const settings = await siteService.getHomepage();
  return res
    .status(200)
    .json(createApiResponse({ message: 'Sale settings fetched.', data: settings.sale }));
});

export const updateSale = asyncHandler(async (req, res) => {
  const data = await siteService.updateSale(req.body);
  return res.status(200).json(createApiResponse({ message: 'Sale settings updated.', data }));
});

// ─── Admin: Visibility ─────────────────────────────────────────────────────

export const updateVisibility = asyncHandler(async (req, res) => {
  const data = await siteService.updateVisibility(req.body);
  return res.status(200).json(createApiResponse({ message: 'Visibility settings updated.', data }));
});

// ─── Admin: Featured Categories ────────────────────────────────────────────

export const updateFeaturedCategories = asyncHandler(async (req, res) => {
  const data = await siteService.updateFeaturedCategories(req.body.categories);
  return res
    .status(200)
    .json(createApiResponse({ message: 'Featured categories updated.', data }));
});

// ─── Admin: Homepage layout ────────────────────────────────────────────────

export const updateLayout = asyncHandler(async (req, res) => {
  const data = await siteService.updateLayout(req.body || {});
  return res.status(200).json(createApiResponse({ message: 'Homepage updated.', data }));
});

export const uploadImage = asyncHandler(async (req, res) => {
  const data = await siteService.uploadImage(req.file || null);
  return res.status(201).json(createApiResponse({ message: 'Image uploaded.', data }));
});

// ─── Admin: Banners ────────────────────────────────────────────────────────

export const listBanners = asyncHandler(async (_req, res) => {
  const data = await siteService.listBanners();
  return res.status(200).json(createApiResponse({ message: 'Banners fetched.', data }));
});

export const addBanner = asyncHandler(async (req, res) => {
  const data = await siteService.addBanner(req.body, req.file || null);
  return res.status(201).json(createApiResponse({ message: 'Banner created.', data }));
});

export const updateBanner = asyncHandler(async (req, res) => {
  const data = await siteService.updateBanner(req.params.bannerId, req.body, req.file || null);
  return res.status(200).json(createApiResponse({ message: 'Banner updated.', data }));
});

export const deleteBanner = asyncHandler(async (req, res) => {
  const data = await siteService.deleteBanner(req.params.bannerId);
  return res.status(200).json(createApiResponse({ message: 'Banner deleted.', data }));
});
