import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import adminService from './admin.service.js';

export const getAdminStatus = asyncHandler(async (_req, res) => {
  return res.status(200).json(createApiResponse({ message: 'Admin module initialized (MVC).' }));
});

export const getDashboardMetrics = asyncHandler(async (_req, res) => {
  const data = await adminService.getDashboard();
  return res.status(200).json(createApiResponse({ message: 'Admin dashboard scaffold ready.', data }));
});

export const getInventoryAlerts = asyncHandler(async (_req, res) => {
  const data = await adminService.getInventoryAlerts();
  return res.status(200).json(createApiResponse({ message: 'Inventory alerts scaffold ready.', data }));
});
