import express from 'express';
import { createApiRouter } from './api/routes/index.js';
import {
  errorHandler,
  registerCommonMiddleware,
} from './api/middleware/common.middleware.js';
import { DataStore } from './application/ports/data-store.js';
import { MemoryStore } from './infrastructure/memory/memory-store.js';
import { Store } from './infrastructure/memory/store.js';

export function createApp(source: Store | DataStore, requireAuth = true) {
  const dataStore: DataStore =
    'mode' in source ? source : new MemoryStore(source);
  const app = express();

  registerCommonMiddleware(app);

  app.get('/api/health', (_req, res) =>
    res.json({ status: 'ok', storage: dataStore.mode }),
  );

  app.use('/api', createApiRouter(dataStore, requireAuth));

  app.use(errorHandler);

  return app;
}
