import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import {
  createPaymentIntent,
  getPaymentFeeRules,
  getPaymentsStatus,
  paymentFailure,
  listMyPayments,
  requestRefund,
  taxPreview,
  verifyPayment
} from './payments.controller.js';
import { paymentsValidation } from './payments.validation.js';

const paymentsRoutes = Router();

paymentsRoutes.get('/status', getPaymentsStatus);
paymentsRoutes.get('/fee-rules', getPaymentFeeRules);
paymentsRoutes.get('/me', protect, listMyPayments);
paymentsRoutes.post('/tax-preview', protect, taxPreview);
paymentsRoutes.post('/intent', protect, paymentsValidation.createIntent, createPaymentIntent);
paymentsRoutes.post('/verify', protect, paymentsValidation.verify, verifyPayment);
paymentsRoutes.post('/failure', protect, paymentFailure);
paymentsRoutes.post('/:orderId/refund-request', protect, requestRefund);

export default paymentsRoutes;
