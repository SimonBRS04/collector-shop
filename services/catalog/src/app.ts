import { createErrorHandler, createMetrics, notFoundHandler, type Logger } from '@collector/shared';
import express from 'express';
import helmet from 'helmet';
import type { Database } from './database.ts';
import { healthRouter } from './routes/health.routes.ts';

interface Dependencies {
  db: Database;
  logger: Logger;
}

/**
 * Builds the HTTP application. The order of the middlewares matters:
 * metrics first (every request is measured), error handling last.
 */
export function createApp({ db, logger }: Dependencies): express.Express {
  const { metricsMiddleware, metricsHandler } = createMetrics('catalog');
  const app = express();

  app.use(metricsMiddleware);
  app.use(helmet()); // defensive HTTP headers; also removes "X-Powered-By: Express"
  app.use(express.json({ limit: '16kb' })); // bounded request bodies

  app.get('/metrics', metricsHandler);
  app.use(healthRouter(db));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
