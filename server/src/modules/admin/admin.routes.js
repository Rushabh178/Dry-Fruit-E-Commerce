import { Router } from 'express';
import { adminOnly, protect, superAdminOnly } from '../../middlewares/auth.middleware.js';
import { createCoupon, deleteCoupon, listCoupons, updateCoupon } from '../coupons/coupons.controller.js';
import { couponsValidation } from '../coupons/coupons.validation.js';
import {
	createAdminUser,
	exportSalesReport,
	getAdminStatus,
	getDashboardMetrics,
	getInventoryAlerts,
	getPaymentReconciliation,
	processRefund,
	removeAdminUser
} from './admin.controller.js';

const adminRoutes = Router();

adminRoutes.use(protect, adminOnly);
adminRoutes.get('/status', getAdminStatus);
adminRoutes.get('/dashboard', getDashboardMetrics);
adminRoutes.get('/inventory-alerts', getInventoryAlerts);
adminRoutes.get('/payments/reconciliation', getPaymentReconciliation);
adminRoutes.get('/reports/sales/export', exportSalesReport);
adminRoutes.get('/coupons', listCoupons);
adminRoutes.post('/coupons', couponsValidation.create, createCoupon);
adminRoutes.put('/coupons/:couponId', couponsValidation.update, updateCoupon);
adminRoutes.delete('/coupons/:couponId', deleteCoupon);
adminRoutes.patch('/payments/:paymentId/refund', processRefund);
adminRoutes.post('/users/admin', superAdminOnly, createAdminUser);
adminRoutes.delete('/users/admin/:userId', superAdminOnly, removeAdminUser);

export default adminRoutes;
