import { Router } from 'express';
import adminRoutes from '../../modules/admin/admin.routes.js';
import { realtimeRoutes } from '../../utils/realtime.js';
import accessRoutes from '../../modules/access/access.routes.js';
import addressRoutes from '../../modules/address/address.routes.js';
import authRoutes from '../../modules/auth/auth.routes.js';
import couponsRoutes from '../../modules/coupons/coupons.routes.js';
import ordersRoutes from '../../modules/orders/orders.routes.js';
import paymentsRoutes from '../../modules/payments/payments.routes.js';
import productsRoutes from '../../modules/products/products.routes.js';
import serviceAreaRoutes from '../../modules/service-area/service-area.routes.js';
import siteRoutes from '../../modules/site/site.routes.js';
import usersRoutes from '../../modules/users/users.routes.js';
import wishlistRoutes from '../../modules/wishlist/wishlist.routes.js';

const v1Router = Router();

v1Router.get('/status', (_req, res) => {
  res.status(200).json({
    api: 'v1',
    status: 'ready'
  });
});

v1Router.use('/auth', authRoutes);
v1Router.use('/address', addressRoutes);
v1Router.use('/products', productsRoutes);
v1Router.use('/coupons', couponsRoutes);
v1Router.use('/orders', ordersRoutes);
v1Router.use('/payments', paymentsRoutes);
v1Router.use('/users', usersRoutes);
v1Router.use('/admin', adminRoutes);
v1Router.use('/access', accessRoutes);
v1Router.use('/realtime', realtimeRoutes);
v1Router.use('/wishlist', wishlistRoutes);
v1Router.use('/site', siteRoutes);
v1Router.use('/service-area', serviceAreaRoutes);

export default v1Router;
