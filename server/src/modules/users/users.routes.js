import { Router } from 'express';
import { adminOnly, protect } from '../../middlewares/auth.middleware.js';
import { getUserById, getUsersStatus, listUsers, updateMyProfile } from './users.controller.js';
import { usersValidation } from './users.validation.js';

const usersRoutes = Router();

usersRoutes.get('/status', getUsersStatus);
usersRoutes.get('/', protect, adminOnly, listUsers);
usersRoutes.get('/:userId', protect, adminOnly, getUserById);
usersRoutes.patch('/me', protect, usersValidation.updateProfile, updateMyProfile);

export default usersRoutes;
