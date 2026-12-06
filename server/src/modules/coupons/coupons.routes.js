import { Router } from 'express';
import { attachUserIfPresent, protect, requirePermission } from '../../middlewares/auth.middleware.js';
import {
	createCoupon,
	deleteCoupon,
	getCouponsStatus,
	listCoupons,
	listVisibleCoupons,
	updateCoupon,
	validateCoupon
} from './coupons.controller.js';
import { couponsValidation } from './coupons.validation.js';

const couponsRoutes = Router();

couponsRoutes.get('/status', getCouponsStatus);
couponsRoutes.get('/visible', protect, listVisibleCoupons);
couponsRoutes.post('/validate', attachUserIfPresent, couponsValidation.validate, validateCoupon);

couponsRoutes.get('/', protect, requirePermission('coupons.view'), listCoupons);
couponsRoutes.post('/', protect, requirePermission('coupons.create'), couponsValidation.create, createCoupon);
couponsRoutes.put('/:couponId', protect, requirePermission('coupons.edit'), couponsValidation.update, updateCoupon);
couponsRoutes.delete('/:couponId', protect, requirePermission('coupons.delete'), deleteCoupon);

export default couponsRoutes;
