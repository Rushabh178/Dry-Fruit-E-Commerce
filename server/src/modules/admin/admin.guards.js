import mongoose from 'mongoose';
import { requirePermission } from '../../middlewares/auth.middleware.js';
import PermissionGroup from '../access/access.model.js';
import User from '../users/users.model.js';
import accessService from '../access/access.service.js';

const fail = (message, statusCode = 403) => Object.assign(new Error(message), { statusCode });
const isSuperAdmin = (req) => req.user?.role === 'superadmin';

/** Run a requirePermission() middleware as a promise so guards can pick the permission at request time. */
function check(req, ...permissions) {
  return new Promise((resolve, reject) => {
    requirePermission(...permissions)(req, null, (error) => (error ? reject(error) : resolve()));
  });
}

/** GET /users — Users tab needs users.view, Staff tab needs staff.view. A role must be named. */
export async function guardUserList(req, _res, next) {
  try {
    const role = String(req.query.role || '').toLowerCase();
    if (role === 'user') await check(req, 'users.view');
    else if (role === 'admin') await check(req, 'staff.view');
    else if (isSuperAdmin(req)) await check(req, 'users.view', 'staff.view');
    else throw fail('Choose which list to open (role=user or role=admin).', 400);
    return next();
  } catch (error) {
    return next(error);
  }
}

/** Group a delegated manager may hand out must not exceed their own permissions. */
async function assertGroupAllowed(req, groupId) {
  if (req.access?.unrestricted || !groupId) return;
  if (!mongoose.Types.ObjectId.isValid(String(groupId))) return;
  const group = await PermissionGroup.findById(groupId).lean();
  const mine = new Set(req.access?.permissions || []);
  if (group && (group.permissions || []).some((p) => !mine.has(p))) {
    throw fail('You cannot give someone a group that has permissions you do not hold.');
  }
}

/** POST /users/admin — create staff. Needs staff.manage; only the super admin may create an admin. */
export async function guardStaffCreate(req, _res, next) {
  try {
    await check(req, 'staff.manage');
    if (!isSuperAdmin(req)) {
      const wantsAdmin = String(req.body?.role || '').toLowerCase() === 'admin';
      if (wantsAdmin) throw fail('Only the super admin can create an admin account.');
      if (!req.body?.groupId) throw fail('Pick a permission group for this account.', 400);
      await assertGroupAllowed(req, req.body.groupId);
    }
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Anything done to an existing account. The permission needed depends on the target:
 * customers → users.manage, everyone else → staff.manage. Only the super admin may touch admin accounts,
 * nobody may touch the super admin, and nobody can suspend / remove themselves.
 */
export function guardUserTarget({ allowSelf = false } = {}) {
  return async (req, _res, next) => {
    try {
      const userId = String(req.params.userId || '');
      if (!mongoose.Types.ObjectId.isValid(userId)) throw fail('Invalid userId.', 400);
      const target = await User.findById(userId).select('role').lean();
      if (!target) throw fail('User not found.', 404);
      if (target.role === 'superadmin') throw fail('The super admin account cannot be changed here.');
      await check(req, target.role === 'user' ? 'users.manage' : 'staff.manage');
      if (target.role === 'admin' && !isSuperAdmin(req)) throw fail('Only the super admin can change an admin account.');
      if (target.role !== 'user' && !req.access?.unrestricted && userId !== String(req.user.userId)) {
        // Resetting / editing someone more powerful than you would be a way to take their access.
        const theirs = await accessService.resolveForUser(userId, target.role);
        const mine = new Set(req.access?.permissions || []);
        if ((theirs.permissions || []).some((p) => !mine.has(p))) {
          throw fail('That account has permissions you do not hold, so you cannot change it.');
        }
      }
      if (!allowSelf && userId === String(req.user.userId)) throw fail('You cannot do this to your own account.');
      if (req.body?.groupId) await assertGroupAllowed(req, req.body.groupId);
      req.targetUser = target;
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
