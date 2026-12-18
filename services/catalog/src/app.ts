import {
  createErrorHandler,
  createMetrics,
  createRateLimiter,
  notFoundHandler,
  type Auth,
  type Logger,
  type Publish,
} from '@collector/shared';
import express from 'express';
import helmet from 'helmet';
import type { Database } from './database.ts';
import { articlesRouter } from './routes/articles.routes.ts';
import { catalogRouter } from './routes/catalog.routes.ts';
import { healthRouter } from './routes/health.routes.ts';
import { shopsRouter } from './routes/shops.routes.ts';

interface Dependencies {
  db: Database;
  logger: Logger;
  auth: Auth; // Keycloak token checks; the tests give one built on local keys
  rateLimitPerMinute: number;
  publish: Publish; // sends the events to RabbitMQ; the tests can give a fake one
}

/**
 * Builds the HTTP application. The order of the middlewares matters:
 * metrics first (every request is measured), error handling last.
 */
export function createApp({
  db,
  logger,
  auth,
  rateLimitPerMinute,
  publish,
}: Dependencies): express.Express {
  const { metricsMiddleware, metricsHandler } = createMetrics('catalog');
  const app = express();

  app.use(metricsMiddleware);
  app.use(createRateLimiter(rateLimitPerMinute)); // before any route: every route is protected
  app.use(helmet()); // defensive HTTP headers; also removes "X-Powered-By: Express"
  app.use(express.json({ limit: '16kb' })); // bounded request bodies

  app.get('/metrics', metricsHandler);
  app.use(healthRouter(db));
  app.use(catalogRouter(db));
  app.use(shopsRouter(db, auth));
  app.use(articlesRouter(db, auth, publish));

  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}
