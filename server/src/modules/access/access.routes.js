import { Router } from 'express';
import { protect, requirePermission, staffOrDelivery } from '../../middlewares/auth.middleware.js';
import { createApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import accessService from './access.service.js';
import { FIXED_ACCESS, PERMISSION_SECTIONS } from './permissions.catalog.js';

const ok = (res, message, data, status = 200) => res.status(status).json(createApiResponse({ message, data }));
const accessRoutes = Router();

// What can the signed-in staff member see/do? (used by the console to build menus & buttons)
accessRoutes.get(
  '/me',
  protect,
  staffOrDelivery,
  asyncHandler(async (req, res) => {
    const data = await accessService.resolveForUser(req.user.userId, req.user.role);
    return ok(res, 'Permissions fetched.', { role: req.user.role, ...data });
  })
);

// Viewing needs `access.view`; changing anything needs `access.manage` (admin / superadmin always pass).
// Someone with only `access.manage` still cannot hand out permissions they do not hold or edit their own group.
const canView = requirePermission('access.view', 'access.manage');
const canManage = requirePermission('access.manage');

const guardEscalation = (req, _res, next) => {
  if (req.access?.unrestricted) return next();
  const mine = new Set(req.access?.permissions || []);
  const asked = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
  const extra = asked.filter((p) => !mine.has(p));
  if (extra.length) {
    const error = new Error(`You cannot grant permissions you do not have: ${extra.join(', ')}.`);
    error.statusCode = 403;
    return next(error);
  }
  if (req.params.userId && String(req.params.userId) === String(req.user.userId)) {
    const error = new Error('You cannot change your own group.');
    error.statusCode = 403;
    return next(error);
  }
  return next();
};

accessRoutes.use(protect, staffOrDelivery);
accessRoutes.get('/catalog', canView, (_req, res) => ok(res, 'Permission catalog.', PERMISSION_SECTIONS));
accessRoutes.get('/fixed', canView, (_req, res) => ok(res, 'Non-delegable access.', FIXED_ACCESS));
accessRoutes.get('/groups', requirePermission('access.view', 'access.manage', 'staff.manage'), asyncHandler(async (_req, res) => ok(res, 'Groups.', await accessService.listGroups())));
accessRoutes.post('/groups', canManage, guardEscalation, asyncHandler(async (req, res) => ok(res, 'Group created.', await accessService.createGroup(req.body), 201)));
accessRoutes.put('/groups/:groupId', canManage, guardEscalation, asyncHandler(async (req, res) => ok(res, 'Group updated.', await accessService.updateGroup(req.params.groupId, req.body))));
accessRoutes.delete('/groups/:groupId', canManage, asyncHandler(async (req, res) => ok(res, 'Group deleted.', await accessService.deleteGroup(req.params.groupId))));
accessRoutes.get('/staff', canView, asyncHandler(async (_req, res) => ok(res, 'Staff.', await accessService.listStaff())));
accessRoutes.patch('/staff/:userId/group', canManage, guardEscalation, asyncHandler(async (req, res) => {
    if (!req.access?.unrestricted && req.body.groupId) {
      const target = (await accessService.listGroups()).find((g) => g.id === String(req.body.groupId));
      const mine = new Set(req.access?.permissions || []);
      if (target && target.permissions.some((p) => !mine.has(p))) {
        const error = new Error('You cannot assign a group that has permissions you do not hold.');
        error.statusCode = 403;
        throw error;
      }
    }
    return ok(res, 'Group assigned.', await accessService.assignGroup(req.params.userId, req.body.groupId));
  })
);

export default accessRoutes;
