import { AppError } from '../error/AppError.js';
import { httpStatus } from '../http/response.js';
import { verifyToken } from './jwt.js';

export function authenticateAdmin(req, _res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return next(new AppError('Access denied. No token provided.', httpStatus.UNAUTHORIZED));
  }
  try {
    const decoded = verifyToken(token);
    if (!decoded.admin && decoded.role !== 'admin') {
      return next(new AppError('Admin permissions required.', httpStatus.FORBIDDEN));
    }
    req.admin = decoded;
    req.user = { role: 'admin', ...decoded };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function rbac({ resource, action }) {
  return (req, _res, next) => {
    if (!req.user || req.user.role !== 'admin') {
      return next(new AppError(`Permission denied for ${resource}:${action}`, httpStatus.FORBIDDEN));
    }
    return next();
  };
}

