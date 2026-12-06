import { Router } from 'express';
import { protect, requirePermission, staffOnly } from '../../middlewares/auth.middleware.js';
import { createCoupon, deleteCoupon, listCoupons, updateCoupon } from '../coupons/coupons.controller.js';
import { couponsValidation } from '../coupons/coupons.validation.js';
import {
	createAdminUser,
	deleteCustomer,
	exportSalesReport,
	getAdminStatus,
	getDashboardMetrics,
	getInventoryAlerts,
	getPaymentReconciliation,
	listUsers,
	listCustomers,
	updateUser,
	setCustomerActive,
	processRefund,
	getFinanceSummary,
	listFinanceRefunds,
	exportFinanceRefunds,
	removeAdminUser,
	setUserActive,
	forceResetAdminPassword,
	listDeliveryAgents
} from './admin.controller.js';

import accountingRoutes from '../accounting/accounting.routes.js';
import { guardStaffCreate, guardUserList, guardUserTarget } from './admin.guards.js';

const adminRoutes = Router();

// Everyone with console access can READ. Inventory managers are read-only here
// (website content, coupons, payments); write routes below require admin.
adminRoutes.use(protect, staffOnly);
adminRoutes.get('/status', getAdminStatus);
adminRoutes.use('/accounting', accountingRoutes); // permission-checked inside (accounting.*)
adminRoutes.get('/delivery-agents', requirePermission('orders.assign'), listDeliveryAgents);
adminRoutes.get('/dashboard', requirePermission('dashboard.view'), getDashboardMetrics);
adminRoutes.get('/inventory-alerts', requirePermission('inventory.view'), getInventoryAlerts);
adminRoutes.get('/payments/reconciliation', requirePermission('payments.view'), getPaymentReconciliation);
adminRoutes.get('/reports/sales/export', requirePermission('reports.export'), exportSalesReport);
// Customers (role "user" only) — delegable through groups.
adminRoutes.get('/customers', requirePermission('customers.view'), listCustomers);
adminRoutes.patch('/customers/:userId/status', requirePermission('customers.manage'), setCustomerActive);
adminRoutes.get('/coupons', requirePermission('coupons.view'), listCoupons);
adminRoutes.post('/coupons', requirePermission('coupons.create'), couponsValidation.create, createCoupon);
adminRoutes.put('/coupons/:couponId', requirePermission('coupons.edit'), couponsValidation.update, updateCoupon);
adminRoutes.delete('/coupons/:couponId', requirePermission('coupons.delete'), deleteCoupon);
adminRoutes.get('/finance/summary', requirePermission('finance.view'), getFinanceSummary);
adminRoutes.get('/finance/refunds/export', requirePermission('finance.view'), exportFinanceRefunds);
adminRoutes.get('/finance/refunds', requirePermission('finance.view'), listFinanceRefunds);
adminRoutes.patch('/payments/:paymentId/refund', requirePermission('payments.refund'), processRefund);

// Users & staff — delegable through groups (users.* / staff.*); extra safety rules live in admin.guards.js.
adminRoutes.get('/users', guardUserList, listUsers);
adminRoutes.post('/users/admin', guardStaffCreate, createAdminUser);
adminRoutes.delete('/users/admin/:userId', guardUserTarget(), removeAdminUser);
adminRoutes.patch('/users/:userId/password', guardUserTarget({ allowSelf: true }), forceResetAdminPassword);
adminRoutes.patch('/users/:userId', guardUserTarget({ allowSelf: true }), updateUser);
adminRoutes.delete('/users/customer/:userId', guardUserTarget(), deleteCustomer);
adminRoutes.patch('/users/:userId/status', guardUserTarget(), setUserActive);

export default adminRoutes;
