import { lazy } from 'react';
import { Route } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout.jsx';
import ProtectedAdminRoute from '../components/routes/ProtectedAdminRoute.jsx';

const AdminCustomersPage = lazy(() => import('../pages/admin/Customers.jsx'));
const AdminDashboardPage = lazy(() => import('../pages/admin/Dashboard.jsx'));
const AdminLoginPage = lazy(() => import('../pages/admin/AdminLogin.jsx'));
const AdminOrdersPage = lazy(() => import('../pages/admin/Orders.jsx'));
const AdminProductsPage = lazy(() => import('../pages/admin/Products.jsx'));

function AdminRoutes({ wrap }) {
  return (
    <>
      <Route path="secure-admin-login" element={wrap(<AdminLoginPage />)} />
      <Route element={<ProtectedAdminRoute />}>
        <Route path="admin" element={<AdminLayout />}>
          <Route path="dashboard" element={wrap(<AdminDashboardPage />)} />
          <Route path="orders" element={wrap(<AdminOrdersPage />)} />
          <Route path="products" element={wrap(<AdminProductsPage />)} />
          <Route path="customers" element={wrap(<AdminCustomersPage />)} />
        </Route>
      </Route>
    </>
  );
}

export default AdminRoutes;
