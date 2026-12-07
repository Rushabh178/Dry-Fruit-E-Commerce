import { Router } from 'express';
import { protect, requirePermission } from '../../middlewares/auth.middleware.js';
import { uploadSiteImage } from '../../middlewares/upload.middleware.js';
import {
  addBanner,
  deleteBanner,
  getHomepage,
  getSale,
  listBanners,
  updateBanner,
  updateFeaturedCategories,
  updateHero,
  updateLayout,
  updateProductDefaults,
  updateSale,
  updateVisibility,
  uploadImage
} from './site.controller.js';

const siteRoutes = Router();

// Public
siteRoutes.get('/homepage', getHomepage);

// Admin-protected
siteRoutes.patch('/hero', protect, requirePermission('homepage.edit'), uploadSiteImage, updateHero);
siteRoutes.patch('/product-defaults', protect, requirePermission('products.edit'), updateProductDefaults);
siteRoutes.get('/sale', protect, requirePermission('homepage.view'), getSale);
siteRoutes.patch('/sale', protect, requirePermission('homepage.edit'), updateSale);
siteRoutes.patch('/visibility', protect, requirePermission('homepage.edit'), updateVisibility);
siteRoutes.patch('/categories/featured', protect, requirePermission('homepage.edit'), updateFeaturedCategories);
siteRoutes.patch('/layout', protect, requirePermission('homepage.edit'), updateLayout);
siteRoutes.post('/images', protect, requirePermission('homepage.edit'), uploadSiteImage, uploadImage);
siteRoutes.get('/banners', protect, requirePermission('banners.view'), listBanners);
siteRoutes.post('/banners', protect, requirePermission('banners.edit'), uploadSiteImage, addBanner);
siteRoutes.patch('/banners/:bannerId', protect, requirePermission('banners.edit'), uploadSiteImage, updateBanner);
siteRoutes.delete('/banners/:bannerId', protect, requirePermission('banners.edit'), deleteBanner);

export default siteRoutes;
