import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../error/AppError.js';
import { httpStatus } from '../http/response.js';

export function signAdminToken() {
  return jwt.sign({ role: 'admin', admin: true }, env.auth.jwtSecret, { expiresIn: env.auth.jwtExpiresIn });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, env.auth.jwtSecret);
  } catch {
    throw new AppError('Invalid or expired token.', httpStatus.UNAUTHORIZED);
  }
}

export function tryVerifyAdminHeader(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    const decoded = jwt.verify(authHeader.slice(7).trim(), env.auth.jwtSecret);
    return decoded?.admin || decoded?.role === 'admin' ? decoded : null;
  } catch {
    return null;
  }
}

