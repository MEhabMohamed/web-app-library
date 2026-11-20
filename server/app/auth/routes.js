import { Router } from 'express';
import { authController } from './controller/auth.controller.js';
import { authenticateAdmin, rbac } from '../../lib/auth/guard.js';
import { asyncHandler } from '../../lib/http/response.js';
import { createRateLimiter } from '../../lib/middleware/rateLimit.js';

export const authRouter = Router();

const loginLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 15, message: 'Too many login attempts.' });

authRouter.get('/verify', authenticateAdmin, authController.verify);
authRouter.post('/login', loginLimiter, asyncHandler(authController.login));
authRouter.post('/change-password', authenticateAdmin, rbac({ resource: 'auth', action: 'change_password' }), asyncHandler(authController.changePassword));

