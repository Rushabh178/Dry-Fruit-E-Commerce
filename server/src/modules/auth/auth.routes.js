import { Router } from 'express';
import { protect } from '../../middlewares/auth.middleware.js';
import { getAuthStatus, login, me, register } from './auth.controller.js';
import { authValidation } from './auth.validation.js';

const authRoutes = Router();

authRoutes.get('/status', getAuthStatus);
authRoutes.post('/register', authValidation.register, register);
authRoutes.post('/login', authValidation.login, login);
authRoutes.get('/me', protect, me);

export default authRoutes;
