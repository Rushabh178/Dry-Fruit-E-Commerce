import { lazy } from 'react';
import AdminLayout from '../layouts/AdminLayout.jsx';
import ProtectedAdminRoute from '../components/routes/ProtectedAdminRoute.jsx';

const AdminCustomersPage = lazy(() => import('../pages/admin/Customers.jsx'));
const AdminDashboardPage = lazy(() => import('../pages/admin/Dashboard.jsx'));
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLogin.jsx'));
const AdminOrdersPage = lazy(() => import('../pages/admin/Orders.jsx'));
const AdminProductsPage = lazy(() => import('../pages/admin/Products.jsx'));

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
            { path: 'customers', element: wrap(<AdminCustomersPage />) }
          ]
        }
      ]
    }
  ];
}
