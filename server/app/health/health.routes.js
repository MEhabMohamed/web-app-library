import { Router } from 'express';
import { checkStorageStatus } from '../../storage.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'web-app-library', timestamp: new Date().toISOString() });
});

healthRouter.get('/status', (_req, res) => {
  res.json(checkStorageStatus());
});

