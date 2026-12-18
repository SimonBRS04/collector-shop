import { createAuth, type Logger } from '@collector/shared';
import { TEST_AUDIENCE, TEST_ISSUER } from '@collector/shared/testing';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import { loadCatalogConfig } from '../../src/config/config.ts';
import { createPool, type Database } from '../../src/database.ts';

const logger = { error: vi.fn() } as unknown as Logger;
// No token is checked in these tests: the keys are never called.
const auth = createAuth({ issuer: TEST_ISSUER, audience: TEST_AUDIENCE, keys: vi.fn() });

/** The application with fake dependencies; nothing is published in these tests. */
function buildApp(db: Database, rateLimitPerMinute = 100) {
  return createApp({ db, logger, auth, rateLimitPerMinute, publish: vi.fn() });
}

/** A fake database: answers, or fails like an unreachable server. */
function fakeDb(available: boolean): Database {
  return {
    query: vi.fn(async () => {
      if (!available) throw new Error('connect ECONNREFUSED');
      return { rows: [] };
    }),
  } as unknown as Database;
}

describe('health probes', () => {
  it('reports the process alive', async () => {
    const response = await request(buildApp(fakeDb(true))).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'UP' });
  });

  it('reports ready when the database answers', async () => {
    const response = await request(buildApp(fakeDb(true))).get('/health/ready');

    expect(response.status).toBe(200);
  });

  it('reports not ready (503) when the database is unreachable', async () => {
    const response = await request(buildApp(fakeDb(false))).get('/health/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: 'Database unavailable' });
  });
});

describe('application', () => {
  it('sends defensive headers and hides the framework', async () => {
    const response = await request(buildApp(fakeDb(true))).get('/health/live');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('exposes the Prometheus metrics of the catalog service', async () => {
    const response = await request(buildApp(fakeDb(true))).get('/metrics');

    expect(response.status).toBe(200);
    expect(response.text).toContain('service="catalog"');
  });

  it('limits the number of requests per client (429)', async () => {
    const app = buildApp(fakeDb(true), 1);
    await request(app).get('/health/ready');

    const response = await request(app).get('/health/ready');

    expect(response.status).toBe(429);
  });

  it('answers 404 on an unknown route', async () => {
    const response = await request(buildApp(fakeDb(true))).get('/nothing');

    expect(response.status).toBe(404);
  });
});

describe('configuration', () => {
  it('refuses to start without a database URL', () => {
    expect(() => loadCatalogConfig({})).toThrow(/DATABASE_URL/);
  });

  it('refuses to start without the Keycloak settings', () => {
    expect(() =>
      loadCatalogConfig({ DATABASE_URL: 'postgres://catalog:x@localhost:5432/catalog' }),
    ).toThrow(/KEYCLOAK_ISSUER/);
  });

  it('refuses to start without the RabbitMQ URL', () => {
    expect(() => loadCatalogConfig({})).toThrow(/RABBITMQ_URL/);
  });

  it('reads the database URL, the Keycloak settings and the RabbitMQ URL', () => {
    const config = loadCatalogConfig({
      DATABASE_URL: 'postgres://catalog:x@localhost:5432/catalog',
      KEYCLOAK_ISSUER: 'http://localhost:8080/realms/collector',
      KEYCLOAK_JWKS_URL: 'http://keycloak:8080/realms/collector/protocol/openid-connect/certs',
      RABBITMQ_URL: 'amqp://collector:x@rabbitmq:5672',
    });

    expect(config.DATABASE_URL).toBe('postgres://catalog:x@localhost:5432/catalog');
    expect(config.RABBITMQ_URL).toBe('amqp://collector:x@rabbitmq:5672');
    expect(config.KEYCLOAK_AUDIENCE).toBe('collector-api');
  });
});

describe('database pool', () => {
  it('connects lazily, with a bounded number of connections', async () => {
    const pool = createPool('postgres://catalog:x@localhost:5432/catalog');

    expect(pool.options.max).toBe(10);
    expect(pool.totalCount).toBe(0); // no connection opened before the first query
    await pool.end();
  });
});
