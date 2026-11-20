import { AppError } from '../error/AppError.js';
import { httpStatus } from '../http/response.js';

export function assertSafeHttpUrl(rawUrl, fieldName = 'URL') {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new AppError(`${fieldName} is required`, httpStatus.BAD_REQUEST);
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(`Invalid ${fieldName}`, httpStatus.BAD_REQUEST);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError(`${fieldName} must use http or https protocol`, httpStatus.BAD_REQUEST);
  }
  return trimmed;
}

export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

