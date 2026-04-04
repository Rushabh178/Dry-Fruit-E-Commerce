import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { adminLogin, forgotPassword, getAuthStatus, googleLogin, login, me, register, resetPassword } from './auth.controller.js';
import { authValidation } from './auth.validation.js';

const authRoutes = Router();

authRoutes.get('/status', getAuthStatus);
authRoutes.post('/register', authValidation.register, register);
authRoutes.post('/login', authValidation.login, login);
authRoutes.post('/admin/login', authValidation.login, adminLogin);
authRoutes.post('/google', authValidation.google, googleLogin);
authRoutes.get('/me', protect, me);
authRoutes.post('/forgot-password', forgotPassword);
authRoutes.post('/reset-password', resetPassword);

export default authRoutes;
