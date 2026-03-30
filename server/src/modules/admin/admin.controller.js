import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import adminService from './admin.service.js';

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

export const processRefund = asyncHandler(async (req, res) => {
  const data = await adminService.processRefund(req.params.paymentId, req.body);
  return res.status(200).json(createApiResponse({ message: 'Refund action processed successfully.', data }));
});
