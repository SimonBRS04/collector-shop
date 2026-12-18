// US-A3 — As a visitor without an account, I want to browse the catalog.
// Played on the real application and database; the articles are created through the API,
// so they go through the real automatic control.
import { createAuth, type Logger } from '@collector/shared';
import {
  createTestIdentityProvider,
  TEST_AUDIENCE,
  TEST_ISSUER,
  type TestIdentityProvider,
} from '@collector/shared/testing';
import type express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

  // One validated and one rejected article (phone number in the description).
  const token = await identity.tokenFor('seller-1', ['seller']);
  const shop = await request(app)
    .post('/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Le coin Pokémon' });
  const categories = await request(app).get('/categories');
  const categoryId = categories.body.items[0].id;
  const base = {
    shopId: shop.body.id,
    categoryId,
    priceCents: 650,
    shippingCents: 250,
    photos: ['https://images.collector.example/demo/booster.jpg'],
  };
  await request(app)
    .post('/articles')
    .set('Authorization', `Bearer ${token}`)
    .send({
      ...base,
      title: 'Aventures Ensemble — booster',
      description: 'One sealed booster, bought at release and kept in a binder ever since.',
    });
  await request(app)
    .post('/articles')
    .set('Authorization', `Bearer ${token}`)
    .send({
      ...base,
      title: 'Booster to sell quickly',
      description: 'One sealed booster, never opened, call me at 06 12 34 56 78 to arrange.',
    });
});

afterAll(async () => {
  await database?.drop();
});

describe('US-A3 — browse the catalog without an account', () => {
  it('US-A3: a visitor without a token sees only the VALIDATED articles (200)', async () => {
    const response = await request(app).get('/articles');

    expect(response.status).toBe(200);
    expect(response.body.items.map((item: { title: string }) => item.title)).toEqual([
      'Aventures Ensemble — booster',
    ]);
    expect(response.body).toMatchObject({ page: 1, pageSize: 20, total: 1 });
  });

  it('US-A3: each article shows its price, shipping cost, photos and private-seller shop', async () => {
    const [item] = (await request(app).get('/articles')).body.items;

    expect(item).toMatchObject({
      priceCents: 650,
      shippingCents: 250,
      photos: ['https://images.collector.example/demo/booster.jpg'],
      shop: { name: 'Le coin Pokémon', sellerStatus: 'PRIVATE' },
    });
  });

  it('US-A3: no personal data is exposed (no seller identifier)', async () => {
    const response = await request(app).get('/articles');

    expect(JSON.stringify(response.body)).not.toContain('seller-1');
  });

  it('US-A3: a page larger than 50 articles is refused (400)', async () => {
    const response = await request(app).get('/articles?pageSize=51');

    expect(response.status).toBe(400);
  });

  it('US-A3: the categories are public', async () => {
    const response = await request(app).get('/categories');

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(7);
  });
});
