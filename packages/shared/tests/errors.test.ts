import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createErrorHandler, HttpError, notFoundHandler, type Logger } from '../src/index.ts';

/** Builds a minimal application using the shared error handling, as a service would. */
function buildApp(logger: Logger) {
  const app = express();
  app.get('/forbidden', () => {
    throw new HttpError(403, 'You can only edit your own articles');
  });
  app.get('/invalid', () => {
    throw new HttpError(400, 'Invalid article', [{ field: 'price', message: 'must be positive' }]);
  });
  app.get('/crash', () => {
    throw new Error('connection refused by postgres://admin:secret@db');
  });
  app.use(notFoundHandler);
  app.use(createErrorHandler(logger));
  return app;
}

function fakeLogger() {
  return { error: vi.fn() } as unknown as Logger;
}

describe('error handling', () => {
  it('answers with the status and message of an HttpError', async () => {
    const response = await request(buildApp(fakeLogger())).get('/forbidden');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'You can only edit your own articles' });
  });

  it('includes the details of an HttpError when provided', async () => {
    const response = await request(buildApp(fakeLogger())).get('/invalid');

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([{ field: 'price', message: 'must be positive' }]);
  });

  it('answers 404 for an unknown route', async () => {
    const response = await request(buildApp(fakeLogger())).get('/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Route GET /unknown not found' });
  });

  it('hides the internal details of an unexpected error and logs it', async () => {
    const logger = fakeLogger();

    const response = await request(buildApp(logger)).get('/crash');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Internal server error' });
    expect(JSON.stringify(response.body)).not.toContain('secret');
    expect(logger.error).toHaveBeenCalledOnce();
  });
});
