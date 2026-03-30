import jwt from 'jsonwebtoken';
import env from '../config/env.js';

const VALID_ROLES = ['user', 'admin', 'superadmin'];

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

export const requireAuth = protect;
export const requireAdmin = adminOnly;
export const requireSuperAdmin = superAdminOnly;
