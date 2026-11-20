import { Router } from 'express';
import { appCatalogController } from './controller/app-catalog.controller.js';
import { authenticateAdmin, rbac } from '../../lib/auth/guard.js';
import { thumbnailUpload } from '../../lib/upload/multer.js';
import { createRateLimiter } from '../../lib/middleware/rateLimit.js';
import { asyncHandler } from '../../lib/http/response.js';

export const appCatalogRouter = Router();
const submitLimiter = createRateLimiter({ windowMs: 15 * 60_000, max: 30, message: 'Too many submissions.' });

appCatalogRouter.get('/', asyncHandler(appCatalogController.list));
appCatalogRouter.post('/', submitLimiter, thumbnailUpload.single('thumbnailFile'), asyncHandler(appCatalogController.create));
appCatalogRouter.put('/reorder', authenticateAdmin, rbac({ resource: 'apps', action: 'reorder' }), asyncHandler(appCatalogController.reorder));
appCatalogRouter.put('/:id', authenticateAdmin, rbac({ resource: 'apps', action: 'update' }), thumbnailUpload.single('thumbnailFile'), asyncHandler(appCatalogController.update));
appCatalogRouter.delete('/:id', authenticateAdmin, rbac({ resource: 'apps', action: 'delete' }), asyncHandler(appCatalogController.remove));
