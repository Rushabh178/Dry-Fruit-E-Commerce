import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import adminService from './admin.service.js';
import financeService from './finance.service.js';

export const getAdminStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Admin module initialized (MVC).' }));
});

export const getDashboardMetrics = asyncHandler(async (_req, res) => {
  const data = await adminService.getDashboard();
  return res.status(200).json(createApiResponse({ message: 'Admin dashboard metrics fetched successfully.', data }));
});

export const getInventoryAlerts = asyncHandler(async (_req, res) => {
  const data = await adminService.getInventoryAlerts();
  return res.status(200).json(createApiResponse({ message: 'Inventory alerts fetched successfully.', data }));
});

export const createAdminUser = asyncHandler(async (req, res) => {
  const data = await adminService.createAdmin(req.body);
  return res.status(201).json(createApiResponse({ message: 'Admin user created successfully.', data }));
});

export const removeAdminUser = asyncHandler(async (req, res) => {
  const data = await adminService.removeAdmin(req.params.userId);
  return res.status(200).json(createApiResponse({ message: 'Admin user removed successfully.', data }));
});

export const listDeliveryAgents = asyncHandler(async (_req, res) => {
  const data = await adminService.listDeliveryAgents();
  return res.status(200).json(createApiResponse({ message: 'Delivery agents fetched successfully.', data }));
});

export const getPaymentReconciliation = asyncHandler(async (_req, res) => {
  const data = await adminService.getPaymentReconciliation();
  return res.status(200).json(createApiResponse({ message: 'Payment reconciliation fetched successfully.', data }));
});

export const exportSalesReport = asyncHandler(async (req, res) => {
  const data = await adminService.exportSalesReport({ format: req.query.format });
  res.setHeader('Content-Type', data.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${data.fileName}"`);
  return res.status(200).send(data.content);
});

export const getFinanceSummary = asyncHandler(async (_req, res) => {
  const data = await financeService.summary();
  return res.status(200).json(createApiResponse({ message: 'Finance summary fetched successfully.', data }));
});

export const listFinanceRefunds = asyncHandler(async (req, res) => {
  const data = await financeService.listRefunds(req.query);
  return res.status(200).json(createApiResponse({ message: 'Refunds fetched successfully.', data }));
});

export const exportFinanceRefunds = asyncHandler(async (req, res) => {
  const data = await financeService.exportCsv(req.query);
  res.setHeader('Content-Type', data.mimeType);
  res.setHeader('Content-Disposition', `attachment; filename="${data.fileName}"`);
  return res.status(200).send(data.content);
});

export const processRefund = asyncHandler(async (req, res) => {
  const data = await adminService.processRefund(req.params.paymentId, req.body, req.user);
  return res.status(200).json(createApiResponse({ message: 'Refund action processed successfully.', data }));
});

export const forceResetAdminPassword = asyncHandler(async (req, res) => {
  const data = await adminService.forceResetAdminPassword(req.params.userId, req.body.password);
  return res.status(200).json(createApiResponse({ message: 'Password reset successfully.', data }));
});

// ─── Superadmin: User Management ──────────────────────────────────────────

export const listUsers = asyncHandler(async (req, res) => {
  const data = await adminService.listUsers({
    role: req.query.role,
    page: req.query.page,
    limit: req.query.limit
  });
  return res.status(200).json(createApiResponse({ message: 'Users fetched successfully.', data }));
});

export const updateUser = asyncHandler(async (req, res) => {
  const data = await adminService.updateUser(req.params.userId, req.body);
  return res.status(200).json(createApiResponse({ message: 'User updated.', data }));
});

export const listCustomers = asyncHandler(async (_req, res) => {
  const data = await adminService.listCustomers();
  return res.status(200).json(createApiResponse({ message: 'Customers fetched successfully.', data }));
});

export const setCustomerActive = asyncHandler(async (req, res) => {
  const data = await adminService.setCustomerActive(req.params.userId, req.body?.isActive);
  return res.status(200).json(createApiResponse({ message: 'Customer updated.', data }));
});

export const deleteCustomer = asyncHandler(async (req, res) => {
  const data = await adminService.deleteCustomer(req.params.userId);
  return res.status(200).json(createApiResponse({ message: 'Customer deleted successfully.', data }));
});

export const setUserActive = asyncHandler(async (req, res) => {
  const isActive = req.body.isActive;
  if (typeof isActive !== 'boolean' && isActive !== 'true' && isActive !== 'false') {
    const error = new Error('isActive must be a boolean.');
    error.statusCode = 400;
    throw error;
  }
  const data = await adminService.setUserActive(req.params.userId, isActive);
  return res.status(200).json(createApiResponse({ message: 'User status updated.', data }));
});
