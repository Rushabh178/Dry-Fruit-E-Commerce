import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import {
  createPaymentIntent,
  getPaymentsStatus,
  paymentFailure,
  listMyPayments,
  verifyPayment
} from './payments.controller.js';
import { paymentsValidation } from './payments.validation.js';

const paymentsRoutes = Router();

paymentsRoutes.get('/status', getPaymentsStatus);
paymentsRoutes.get('/me', protect, listMyPayments);
// protect is optional for intent/verify — falls back to guest if no token
paymentsRoutes.post('/intent', paymentsValidation.createIntent, createPaymentIntent);
paymentsRoutes.post('/verify', paymentsValidation.verify, verifyPayment);
paymentsRoutes.post('/failure', paymentFailure);

export default paymentsRoutes;
