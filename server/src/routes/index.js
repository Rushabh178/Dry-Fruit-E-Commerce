import { Router } from 'express';
import adminRoutes from '../modules/admin/admin.routes.js';
import accessRoutes from '../modules/access/access.routes.js';
import addressRoutes from '../modules/address/address.routes.js';
import authRoutes from '../modules/auth/auth.routes.js';
import couponsRoutes from '../modules/coupons/coupons.routes.js';
import wishlistRoutes from '../modules/wishlist/wishlist.routes.js';
import v1Router from './v1/index.js';

const apiRouter = Router();

apiRouter.use('/auth', authRoutes);
apiRouter.use('/wishlist', wishlistRoutes);
apiRouter.use('/coupons', couponsRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/access', accessRoutes);
apiRouter.use('/address', addressRoutes);
apiRouter.use('/v1', v1Router);

export default apiRouter;
