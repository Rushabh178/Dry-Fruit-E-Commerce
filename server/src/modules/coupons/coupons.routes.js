import { Router } from 'express';
import { getCouponsStatus, listCoupons, validateCoupon } from './coupons.controller.js';
import { couponsValidation } from './coupons.validation.js';

const couponsRoutes = Router();

couponsRoutes.get('/status', getCouponsStatus);
couponsRoutes.get('/', listCoupons);
couponsRoutes.post('/validate', couponsValidation.validate, validateCoupon);

export default couponsRoutes;
