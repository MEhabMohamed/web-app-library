import crypto from 'crypto';

export function correlationId(req, res, next) {
  const id = req.headers['x-correlation-id'] || crypto.randomUUID();
  req.correlationId = String(id);
  res.setHeader('X-Correlation-Id', req.correlationId);
  next();
}

