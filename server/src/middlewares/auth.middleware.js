import jwt from 'jsonwebtoken';
import env from '../config/env.js';

// Roles:
//  user               – customer
//  admin / superadmin – full console access
//  inventory_manager  – console access; manages inventory + orders (assigns deliveries); read-only elsewhere
//  delivery           – delivery panel only (own assigned orders)
const VALID_ROLES = ['user', 'admin', 'superadmin', 'inventory_manager', 'staff', 'delivery'];
const CONSOLE_ROLES = ['admin', 'superadmin', 'inventory_manager', 'staff'];

export function protect(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    const error = new Error('Authentication required.');
    error.statusCode = 401;
    return next(error);
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (!payload?.userId || !payload?.role) {
      const error = new Error('Token payload is invalid.');
      error.statusCode = 401;
      return next(error);
    }

    req.user = payload;
    return next();
  } catch (_error) {
    const error = new Error('Invalid or expired token.');
    error.statusCode = 401;
    return next(error);
  }
}

export function attachUserIfPresent(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return next();
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload?.userId && payload?.role) {
      req.user = payload;
    }
  } catch (_error) {
    // Ignore invalid optional token for public endpoints.
  }

  return next();
}

export function authorizeRoles(...allowedRoles) {
  const normalizedAllowedRoles = allowedRoles
    .flat()
    .map((role) => String(role || '').trim().toLowerCase())
    .filter((role) => VALID_ROLES.includes(role));

  return (req, _res, next) => {
    if (!req.user?.role) {
      const error = new Error('Authentication required.');
      error.statusCode = 401;
      return next(error);
    }

    const userRole = String(req.user.role).trim().toLowerCase();
    if (!normalizedAllowedRoles.includes(userRole)) {
      const error = new Error('Insufficient permissions for this action.');
      error.statusCode = 403;
      return next(error);
    }

    return next();
  };
}

export function adminOnly(req, _res, next) {
  return authorizeRoles('admin', 'superadmin')(req, _res, next);
}

export function superAdminOnly(req, _res, next) {
  return authorizeRoles('superadmin')(req, _res, next);
}

/** Anyone who may open the admin console (read access). */
export function staffOnly(req, _res, next) {
  return authorizeRoles(...CONSOLE_ROLES)(req, _res, next);
}

export function deliveryOnly(req, _res, next) {
  return authorizeRoles('delivery')(req, _res, next);
}

export function staffOrDelivery(req, _res, next) {
  return authorizeRoles(...CONSOLE_ROLES, 'delivery')(req, _res, next);
}

/**
 * Allow the request only if the user holds at least one of the given permissions.
 * Admin / superadmin are never restricted; staff get what their group grants.
 */
export function requirePermission(...permissions) {
  const wanted = permissions.flat();
  return async (req, _res, next) => {
    try {
      if (!req.user?.role) {
        const error = new Error('Authentication required.');
        error.statusCode = 401;
        return next(error);
      }
      const { default: accessService } = await import('../modules/access/access.service.js');
      const access = await accessService.resolveForUser(req.user.userId, req.user.role);
      req.access = access;
      if (access.unrestricted || wanted.some((p) => access.permissions.includes(p))) {
        return next();
      }
      const error = new Error('Your group does not have permission for this action.');
      error.statusCode = 403;
      return next(error);
    } catch (error) {
      return next(error);
    }
  };
}

export const requireAuth = protect;
export const requireAdmin = adminOnly;
export const requireSuperAdmin = superAdminOnly;
