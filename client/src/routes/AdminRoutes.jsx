import { lazy } from 'react';
import AdminLayout from '../layouts/AdminLayout.jsx';
import Live from '../components/live/Live.jsx';
import ProtectedAdminRoute from '../components/routes/ProtectedAdminRoute.jsx';

const AdminCustomersPage = lazy(() => import('../pages/admin/Customers.jsx'));
const AdminDashboardPage = lazy(() => import('../pages/admin/Dashboard.jsx'));
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLogin.jsx'));
const AdminOrdersPage = lazy(() => import('../pages/admin/Orders.jsx'));
const AdminProductsPage = lazy(() => import('../pages/admin/Products.jsx'));
const AdminCouponsPage = lazy(() => import('../pages/admin/Coupons.jsx'));
const AdminReviewsPage = lazy(() => import('../pages/admin/Reviews.jsx'));
const AdminInventoryPage = lazy(() => import('../pages/admin/Inventory.jsx'));
const AdminHomepagePage = lazy(() => import('../pages/AdminHomepagePage.jsx'));
const AdminUsersPage = lazy(() => import('../pages/AdminUsersPage.jsx'));
const AdminBannersPage = lazy(() => import('../pages/AdminBannersPage.jsx'));
const AccessControlPage = lazy(() => import('../pages/admin/AccessControl.jsx'));
const DeliveryPage = lazy(() => import('../pages/delivery/DeliveryPage.jsx'));

export function createAdminRoutes(wrap) {
  return [
    { path: 'secure-admin-login', element: wrap(<AdminLoginPage />) },
    {
      element: <ProtectedAdminRoute allowedRoles={['delivery']} />,
      children: [{ path: 'delivery', element: wrap(<DeliveryPage />) }]
    },
    {
      element: <ProtectedAdminRoute />,
      children: [
        {
          path: 'admin',
          element: <AdminLayout />,
          children: [
            { path: 'dashboard', element: wrap(<Live topics={['orders', 'products', 'payments', 'coupons', 'access']}><AdminDashboardPage /></Live>) },
            { path: 'orders', element: wrap(<Live topics={['orders']}><AdminOrdersPage /></Live>) },
            { path: 'products', element: wrap(<Live topics={['products']}><AdminProductsPage /></Live>) },
            { path: 'customers', element: wrap(<Live topics={['access']}><AdminCustomersPage /></Live>) },
            { path: 'coupons', element: wrap(<Live topics={['coupons']}><AdminCouponsPage /></Live>) },
            { path: 'reviews', element: wrap(<Live topics={['products']}><AdminReviewsPage /></Live>) },
            { path: 'users', element: wrap(<Live topics={['access']}><AdminUsersPage initialTab="user" /></Live>) },
            { path: 'admins', element: wrap(<Live topics={['access']}><AdminUsersPage initialTab="admin" /></Live>) },
            { path: 'homepage', element: wrap(<Live remount topics={['site']}><AdminHomepagePage /></Live>) },
            { path: 'banners', element: wrap(<Live topics={['site']}><AdminBannersPage /></Live>) },
            { path: 'inventory', element: wrap(<Live topics={['products']}><AdminInventoryPage /></Live>) },
            { path: 'access', element: wrap(<AccessControlPage />) }
          ]
        }
      ]
    }
  ];
}
