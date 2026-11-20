import { Router } from 'express';
import { healthRouter } from './app/health/health.routes.js';
import { authRouter } from './app/auth/routes.js';
import { appCatalogRouter } from './app/app-catalog/routes.js';
import { pendingAppRouter } from './app/pending-app/routes.js';

export const routes = Router();

routes.use('/', healthRouter);
routes.use('/auth', authRouter);
routes.use('/apps', appCatalogRouter);
routes.use('/pending-apps', pendingAppRouter);

