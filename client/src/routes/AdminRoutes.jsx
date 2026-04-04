import { lazy } from 'react';
import AdminLayout from '../layouts/AdminLayout.jsx';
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

export function createAdminRoutes(wrap) {
  return [
    { path: 'secure-admin-login', element: wrap(<AdminLoginPage />) },
    {
      element: <ProtectedAdminRoute />,
      children: [
        {
          path: 'admin',
          element: <AdminLayout />,
          children: [
            { path: 'dashboard', element: wrap(<AdminDashboardPage />) },
            { path: 'orders', element: wrap(<AdminOrdersPage />) },
            { path: 'products', element: wrap(<AdminProductsPage />) },
            { path: 'customers', element: wrap(<AdminCustomersPage />) },
            { path: 'coupons', element: wrap(<AdminCouponsPage />) },
            { path: 'reviews', element: wrap(<AdminReviewsPage />) },
            { path: 'users', element: wrap(<AdminUsersPage initialTab="user" />) },
            { path: 'admins', element: wrap(<AdminUsersPage initialTab="admin" />) },
            { path: 'homepage', element: wrap(<AdminHomepagePage />) },
            { path: 'banners', element: wrap(<AdminBannersPage />) },
            { path: 'inventory', element: wrap(<AdminInventoryPage />) }
          ]
        }
      ]
    }
  ];
}
