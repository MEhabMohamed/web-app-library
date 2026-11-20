import { httpStatus } from '../http/response.js';
import { cacheProvider } from '../cache/init.js';

export function createRateLimiter({ windowMs = 60_000, max = 100, message = 'Too many requests.', prefix = 'library:rl' } = {}) {
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));

  return async (req, res, next) => {
    const key = `${prefix}:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
    try {
      const count = await cacheProvider.incr(key);
      if (count === 1) {
        await cacheProvider.expire(key, windowSec);
      }
      if (count > max) {
        const ttl = await cacheProvider.ttl(key);
        res.setHeader('Retry-After', String(ttl > 0 ? ttl : windowSec));
        return res.status(httpStatus.TOO_MANY_REQUESTS).json({ error: message });
      }
    } catch (err) {
      console.warn('[rate-limit] Redis unavailable, failing open:', err.message);
    }
    next();
  };
}
