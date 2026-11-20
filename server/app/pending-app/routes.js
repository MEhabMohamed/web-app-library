import { Router } from 'express';
import { pendingAppService } from './service/pending-app.service.js';
import { authenticateAdmin, rbac } from '../../lib/auth/guard.js';
import { asyncHandler, httpStatus, sendJson } from '../../lib/http/response.js';

export const pendingAppRouter = Router();
pendingAppRouter.use(authenticateAdmin);
pendingAppRouter.get('/', rbac({ resource: 'pending_apps', action: 'read' }), asyncHandler(async (_req, res) => sendJson(res, await pendingAppService.list(), httpStatus.OK)));
pendingAppRouter.post('/:id/approve', rbac({ resource: 'pending_apps', action: 'approve' }), asyncHandler(async (req, res) => sendJson(res, await pendingAppService.approve(req.params.id), httpStatus.OK)));
pendingAppRouter.post('/:id/reject', rbac({ resource: 'pending_apps', action: 'reject' }), asyncHandler(async (req, res) => sendJson(res, await pendingAppService.reject(req.params.id, req.body), httpStatus.OK)));
