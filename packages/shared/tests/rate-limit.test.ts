import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createErrorHandler, createRateLimiter, type Logger } from '../src/index.ts';

/** A minimal application limited to two requests per minute. */
function buildApp() {
  const app = express();
  app.use(createRateLimiter(2));
  app.get('/articles', (_req, res) => {
    res.json({ items: [] });
  });
  app.use(createErrorHandler({ error: vi.fn() } as unknown as Logger));
  return app;
}

describe('rate limiting', () => {
  it('lets the requests under the limit through', async () => {
    const app = buildApp();

    expect((await request(app).get('/articles')).status).toBe(200);
    expect((await request(app).get('/articles')).status).toBe(200);
  });

  it('answers 429 in the usual error format beyond the limit', async () => {
    const app = buildApp();
    await request(app).get('/articles');
    await request(app).get('/articles');

    const response = await request(app).get('/articles');

    expect(response.status).toBe(429);
    expect(response.body).toEqual({ error: 'Too many requests, please retry later' });
  });

  it('tells the client its quota with the standard RateLimit headers', async () => {
    const response = await request(buildApp()).get('/articles');

    // e.g. RateLimit: "2-in-1min"; r=1; t=60 (r: requests remaining, t: seconds before reset)
    expect(response.headers['ratelimit']).toMatch(/r=1; t=\d+/);
    expect(response.headers['ratelimit-policy']).toContain('q=2; w=60');
  });
});
