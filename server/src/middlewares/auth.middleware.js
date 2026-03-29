import jwt from 'jsonwebtoken';
import env from '../config/env.js';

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

export function adminOnly(req, _res, next) {
  if (!req.user || req.user.role !== 'admin') {
    const error = new Error('Admin access required.');
    error.statusCode = 403;
    return next(error);
  }

  return next();
}

export const requireAuth = protect;
export const requireAdmin = adminOnly;
