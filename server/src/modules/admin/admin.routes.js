import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import { getAdminStatus, getDashboardMetrics, getInventoryAlerts } from './admin.controller.js';

const adminRoutes = Router();

adminRoutes.use(protect, adminOnly);
adminRoutes.get('/status', getAdminStatus);
adminRoutes.get('/dashboard', getDashboardMetrics);
adminRoutes.get('/inventory-alerts', getInventoryAlerts);

export default adminRoutes;
