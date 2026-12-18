// US-A0 — As a connected seller, I want to create one or more shops to group my articles.
// Each test is one acceptance criterion, played on the real application: real database,
// real token checks (signed with test keys).
import { createAuth, type Logger } from '@collector/shared';
import {
  createTestIdentityProvider,
  TEST_AUDIENCE,
  TEST_ISSUER,
  type TestIdentityProvider,
} from '@collector/shared/testing';
import type express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import { createTestDatabase, type TestDatabase } from '../integration/test-database.ts';

let database: TestDatabase;
let identity: TestIdentityProvider;
let app: express.Express;

beforeAll(async () => {
  database = await createTestDatabase();
  identity = await createTestIdentityProvider();
  const auth = createAuth({ issuer: TEST_ISSUER, audience: TEST_AUDIENCE, keys: identity.keys });
  const logger = { error: vi.fn() } as unknown as Logger;
  app = createApp({ db: database.pool, logger, auth, rateLimitPerMinute: 1000, publish: vi.fn() });
});

afterAll(async () => {
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
});

const sellerToken = () => identity.tokenFor('seller-1', ['seller', 'buyer']);

describe('US-A0 — create a shop', () => {
  it('US-A0: a connected seller creates a shop (201), shown as a private seller', async () => {
    const response = await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${await sellerToken()}`)
      .send({ name: 'Pokémon corner' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ name: 'Pokémon corner', sellerStatus: 'PRIVATE' });
    expect(response.body.id).toEqual(expect.any(String));
  });

  it('US-A0: a user without the seller role is refused (403)', async () => {
    const buyerToken = await identity.tokenFor('buyer-1', ['buyer']);

    const response = await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ name: 'Pokémon corner' });

    expect(response.status).toBe(403);
  });

  it('US-A0: a request without a token is refused (401)', async () => {
    const response = await request(app).post('/shops').send({ name: 'Pokémon corner' });

    expect(response.status).toBe(401);
  });

  it('US-A0: a seller cannot have two shops with the same name (409)', async () => {
    const token = await sellerToken();
    await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Vintage' });

    const response = await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Vintage' });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: 'You already have a shop named "Vintage"' });
  });

  it('US-A0: an invalid name is refused with the faulty field (400)', async () => {
    const response = await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${await sellerToken()}`)
      .send({ name: 'ab' });

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([expect.objectContaining({ field: 'name' })]);
  });
});

describe('US-A0 — list my shops', () => {
  it('US-A0: a seller sees only his own shops', async () => {
    const token = await sellerToken();
    await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Mine' });
    const otherToken = await identity.tokenFor('seller-2', ['seller']);
    await request(app)
      .post('/shops')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ name: 'Not mine' });

    const response = await request(app).get('/shops/mine').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.items.map((shop: { name: string }) => shop.name)).toEqual(['Mine']);
  });
});
