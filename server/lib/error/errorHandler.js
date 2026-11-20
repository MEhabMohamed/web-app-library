import { AppError } from './AppError.js';
import { logger } from '../logger/logger.js';

export function errorHandler(err, req, res, _next) {
  const isMulterErr = err?.name === 'MulterError';
  const appErr =
    err instanceof AppError
      ? err
      : isMulterErr
        ? new AppError(err.message, 400, true)
        : new AppError(err.message || 'Server error', err.statusCode || 500, false);

  logger.error(appErr.message, {
    statusCode: appErr.statusCode,
    operational: appErr.isOperational,
    path: req.originalUrl,
    method: req.method,
    correlationId: req.correlationId,
  });

  if (appErr.isOperational) {
    return res.status(appErr.statusCode).json({ error: appErr.message });
  }
  return res.status(500).json({ error: 'Server error' });
}

