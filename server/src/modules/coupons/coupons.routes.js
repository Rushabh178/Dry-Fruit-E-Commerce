import { Router } from 'express';
import { adminOnly, attachUserIfPresent, protect } from '../../middlewares/auth.middleware.js';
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

couponsRoutes.get('/', protect, adminOnly, listCoupons);
couponsRoutes.post('/', protect, adminOnly, couponsValidation.create, createCoupon);
couponsRoutes.put('/:couponId', protect, adminOnly, couponsValidation.update, updateCoupon);
couponsRoutes.delete('/:couponId', protect, adminOnly, deleteCoupon);

export default couponsRoutes;
