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
const AdminFinancePage = lazy(() => import('../pages/admin/Finance.jsx'));
const FinanceShell = lazy(() => import('../components/finance/FinanceShell.jsx'));
const FinanceOverview = lazy(() => import('../pages/admin/finance/Overview.jsx'));
const FinancePurchaseOrders = lazy(() => import('../pages/admin/finance/PurchaseOrders.jsx'));
const FinancePayables = lazy(() => import('../pages/admin/finance/Payables.jsx'));
const FinanceDocuments = lazy(() => import('../pages/admin/finance/Documents.jsx'));
const FinanceLedger = lazy(() => import('../pages/admin/finance/Ledger.jsx'));
const FinanceJournal = lazy(() => import('../pages/admin/finance/Journal.jsx'));
const FinanceReports = lazy(() => import('../pages/admin/finance/Reports.jsx'));
const FinanceHealth = lazy(() => import('../pages/admin/finance/Health.jsx'));
const FinanceInvoices = lazy(() => import('../pages/admin/finance/Invoices.jsx'));
const FinanceSettings = lazy(() => import('../pages/admin/finance/Settings.jsx'));
const FinanceExpenses = lazy(() => import('../pages/admin/finance/Expenses.jsx'));
const FinanceReconcile = lazy(() => import('../pages/admin/finance/BankReconcile.jsx'));
const FinanceToolbox = lazy(() => import('../pages/admin/finance/Toolbox.jsx'));
const FinancePayroll = lazy(() => import('../pages/admin/finance/Payroll.jsx'));
const AdminInventoryPage = lazy(() => import('../pages/admin/Inventory.jsx'));
const AdminHomepagePage = lazy(() => import('../pages/AdminHomepagePage.jsx'));
const AdminUsersPage = lazy(() => import('../pages/AdminUsersPage.jsx'));
const AdminDeliveryAreasPage = lazy(() => import('../pages/AdminDeliveryAreasPage.jsx'));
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
            { path: 'orders', element: wrap(<Live topics={['orders', 'payments']}><AdminOrdersPage /></Live>) },
            {
              path: 'finance',
              element: wrap(<Live topics={['orders', 'payments', 'accounting']}><FinanceShell /></Live>),
              children: [
                { index: true, element: wrap(<FinanceOverview />) },
                { path: 'refunds', element: wrap(<AdminFinancePage />) },
                { path: 'purchase-orders', element: wrap(<FinancePurchaseOrders />) },
                { path: 'payables', element: wrap(<FinancePayables />) },
                { path: 'expenses', element: wrap(<FinanceExpenses />) },
                { path: 'payroll', element: wrap(<FinancePayroll />) },
                { path: 'invoices', element: wrap(<FinanceInvoices />) },
                { path: 'documents', element: wrap(<FinanceDocuments />) },
                { path: 'reconcile', element: wrap(<FinanceReconcile />) },
                { path: 'toolbox', element: wrap(<FinanceToolbox />) },
                { path: 'ledger', element: wrap(<FinanceLedger />) },
                { path: 'journal', element: wrap(<FinanceJournal />) },
                { path: 'reports', element: wrap(<FinanceReports />) },
                { path: 'health', element: wrap(<FinanceHealth />) },
                { path: 'settings', element: wrap(<FinanceSettings />) }
              ]
            },
            { path: 'products', element: wrap(<Live topics={['products']}><AdminProductsPage /></Live>) },
            { path: 'customers', element: wrap(<Live topics={['access']}><AdminCustomersPage /></Live>) },
            { path: 'coupons', element: wrap(<Live topics={['coupons']}><AdminCouponsPage /></Live>) },
            { path: 'reviews', element: wrap(<Live topics={['products']}><AdminReviewsPage /></Live>) },
            { path: 'users', element: wrap(<Live topics={['access']}><AdminUsersPage initialTab="user" /></Live>) },
            { path: 'admins', element: wrap(<Live topics={['access']}><AdminUsersPage initialTab="admin" /></Live>) },
            { path: 'homepage', element: wrap(<AdminHomepagePage />) },
            { path: 'banners', element: wrap(<Live topics={['site']}><AdminBannersPage /></Live>) },
            { path: 'delivery-areas', element: wrap(<Live topics={['access']}><AdminDeliveryAreasPage /></Live>) },
            { path: 'inventory', element: wrap(<Live topics={['products']}><AdminInventoryPage /></Live>) },
            { path: 'access', element: wrap(<AccessControlPage />) }
          ]
        }
      ]
    }
  ];
}
