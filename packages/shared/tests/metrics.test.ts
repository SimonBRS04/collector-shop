import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createErrorHandler, createMetrics, notFoundHandler, type Logger } from '../src/index.ts';

/** Builds a minimal application measured like a real service, with a router mounted on /api. */
function buildApp() {
  const { metricsMiddleware, metricsHandler } = createMetrics('catalog');
  const app = express();
  app.use(metricsMiddleware);
  app.get('/metrics', metricsHandler);
  const router = express.Router();
  router.get('/articles/:id', (req, res) => {
    res.json({ id: req.params.id });
  });
  app.use('/api', router);
  app.use(notFoundHandler);
  app.use(createErrorHandler({ error: vi.fn() } as unknown as Logger));
  return app;
}

describe('metrics', () => {
  it('exposes the metrics in the Prometheus text format', async () => {
    const response = await request(buildApp()).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toMatch(/^text\/plain/);
    expect(response.text).toContain('process_cpu_user_seconds_total');
  });

  it('measures a request under its route pattern, not its real path', async () => {
    const app = buildApp();
    await request(app).get('/api/articles/42');

    const { text } = await request(app).get('/metrics');

    expect(text).toContain(
      'http_request_duration_seconds_count{service="catalog",method="GET",route="/api/articles/:id",status="200"} 1',
    );
    expect(text).not.toContain('/api/articles/42');
  });

  it('groups the unknown routes under a single label', async () => {
    const app = buildApp();
    await request(app).get('/does-not-exist');

    const { text } = await request(app).get('/metrics');

    expect(text).toContain('route="unmatched",status="404"');
  });
});
