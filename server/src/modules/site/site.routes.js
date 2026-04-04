import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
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
  updateSale,
  updateVisibility
} from './site.controller.js';

const siteRoutes = Router();

// Public
siteRoutes.get('/homepage', getHomepage);

// Admin-protected
siteRoutes.patch('/hero', protect, adminOnly, uploadSiteImage, updateHero);
siteRoutes.get('/sale', protect, adminOnly, getSale);
siteRoutes.patch('/sale', protect, adminOnly, updateSale);
siteRoutes.patch('/visibility', protect, adminOnly, updateVisibility);
siteRoutes.patch('/categories/featured', protect, adminOnly, updateFeaturedCategories);
siteRoutes.get('/banners', protect, adminOnly, listBanners);
siteRoutes.post('/banners', protect, adminOnly, uploadSiteImage, addBanner);
siteRoutes.patch('/banners/:bannerId', protect, adminOnly, uploadSiteImage, updateBanner);
siteRoutes.delete('/banners/:bannerId', protect, adminOnly, deleteBanner);

export default siteRoutes;
