import { Router } from 'express';
import { protect, requirePermission } from '../../middlewares/auth.middleware.js';
import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import service from './service-area.service.js';

const send = (res, message, data, status = 200) => res.status(status).json(createApiResponse({ message, data }));
const router = Router();

// Public: the checkout page asks these.
router.get('/', asyncHandler(async (_req, res) => send(res, 'Delivery areas fetched.', await service.publicConfig())));
router.get('/check/:pincode', asyncHandler(async (req, res) => send(res, 'PIN code checked.', await service.check(req.params.pincode))));

// Admin: areas.view to read, areas.edit to change.
router.get('/admin', protect, requirePermission('areas.view', 'areas.edit'), asyncHandler(async (_req, res) => send(res, 'Delivery areas fetched.', await service.adminOverview())));
router.put('/admin/settings', protect, requirePermission('areas.edit'), asyncHandler(async (req, res) => send(res, 'Settings saved.', await service.saveSettings(req.body || {}))));
router.post('/admin/areas', protect, requirePermission('areas.edit'), asyncHandler(async (req, res) => send(res, 'Area saved.', await service.saveArea(null, req.body || {}), 201)));
router.put('/admin/areas/:id', protect, requirePermission('areas.edit'), asyncHandler(async (req, res) => send(res, 'Area saved.', await service.saveArea(req.params.id, req.body || {}))));
router.delete('/admin/areas/:id', protect, requirePermission('areas.edit'), asyncHandler(async (req, res) => send(res, 'Area removed.', await service.deleteArea(req.params.id))));

export default router;
