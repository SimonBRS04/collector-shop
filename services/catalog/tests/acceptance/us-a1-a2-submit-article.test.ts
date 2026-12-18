// US-A1 — As a connected seller, I want to submit an article in one of my shops.
// US-A2 — As the platform, I want to control each submitted article automatically.
// Each test is one acceptance criterion, played on the real application and database.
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
let shopId: string;
let categoryId: string;

beforeAll(async () => {
  database = await createTestDatabase();
  identity = await createTestIdentityProvider();
  const auth = createAuth({ issuer: TEST_ISSUER, audience: TEST_AUDIENCE, keys: identity.keys });
  const logger = { error: vi.fn() } as unknown as Logger;
  app = createApp({ db: database.pool, logger, auth, rateLimitPerMinute: 1000, publish: vi.fn() });
  const { rows } = await database.pool.query<{ id: string }>(
    "SELECT id FROM categories WHERE name = 'Cartes à collectionner'",
  );
  categoryId = rows[0]!.id;
});

afterAll(async () => {
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
  const shop = await request(app)
    .post('/shops')
    .set('Authorization', `Bearer ${await identity.tokenFor('seller-1', ['seller'])}`)
    .send({ name: 'Le coin Pokémon' });
  shopId = shop.body.id;
});

/** A valid article; each test changes one property. */
function article(changes: Record<string, unknown> = {}) {
  return {
    shopId,
    categoryId,
    title: 'Pokémon 151 — Ultra Premium Collection',
    description: 'Sealed box, never opened, bought at release and stored away from light.',
    priceCents: 14990,
    shippingCents: 800,
    photos: ['https://img.example/upc-151.jpg'],
    ...changes,
  };
}

async function submit(body: object, userId = 'seller-1', roles = ['seller']) {
  return request(app)
    .post('/articles')
    .set('Authorization', `Bearer ${await identity.tokenFor(userId, roles)}`)
    .send(body);
}

describe('US-A1 — submit an article', () => {
  it('US-A1: valid data creates the article (201), which goes through the automatic control', async () => {
    const response = await submit(article());

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      shopId,
      title: 'Pokémon 151 — Ultra Premium Collection',
    });
    expect(['VALIDATED', 'REJECTED']).toContain(response.body.status);
  });

  it("US-A1: submitting in another seller's shop is refused (403)", async () => {
    const response = await submit(article(), 'seller-2');

    expect(response.status).toBe(403);
  });

  it('US-A1: an unknown shop gives 404', async () => {
    const response = await submit(article({ shopId: '00000000-0000-4000-8000-000000000000' }));

    expect(response.status).toBe(404);
  });

  it('US-A1: an invalid field gives 400 with the list of errors', async () => {
    const response = await submit(article({ title: 'ab', priceCents: 'free' }));

    expect(response.status).toBe(400);
    expect(response.body.details.map((d: { field: string }) => d.field)).toEqual([
      'title',
      'priceCents',
    ]);
  });

  it('US-A1: an unknown category gives 400', async () => {
    const response = await submit(article({ categoryId: '00000000-0000-4000-8000-000000000000' }));

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([
      { field: 'categoryId', message: 'Category does not exist' },
    ]);
  });

  it('US-A1: a request without a token is refused (401)', async () => {
    const response = await request(app).post('/articles').send(article());

    expect(response.status).toBe(401);
  });
});

describe('US-A2 — automatic control', () => {
  it('US-A2: an article respecting every rule is VALIDATED', async () => {
    const response = await submit(article());

    expect(response.body).toMatchObject({ status: 'VALIDATED', rejectionReasons: [] });
  });

  it('US-A2: an article without photo is REJECTED with the matching reason', async () => {
    const response = await submit(article({ photos: [] }));

    expect(response.body).toMatchObject({ status: 'REJECTED', rejectionReasons: ['NO_PHOTO'] });
  });

  it('US-A2: a 49-character description is rejected, 50 characters accepted', async () => {
    expect((await submit(article({ description: 'a'.repeat(49) }))).body.status).toBe('REJECTED');
    expect((await submit(article({ description: 'a'.repeat(50) }))).body.status).toBe('VALIDATED');
  });

  it('US-A2: a price of 0 is rejected, 0.01 € accepted; negative shipping is rejected', async () => {
    expect((await submit(article({ priceCents: 0 }))).body.rejectionReasons).toEqual([
      'INVALID_PRICE',
    ]);
    expect((await submit(article({ priceCents: 1 }))).body.status).toBe('VALIDATED');
    expect((await submit(article({ shippingCents: -1 }))).body.rejectionReasons).toEqual([
      'INVALID_SHIPPING_COST',
    ]);
  });

  it('US-A2: a description with an e-mail or a phone number is rejected', async () => {
    const withEmail = 'Sealed box, never opened. Contact me directly: jean.dupont@mail.fr';
    const withPhone = 'Sealed box, never opened, bought at release. Call 06 12 34 56 78';

    expect((await submit(article({ description: withEmail }))).body.rejectionReasons).toEqual([
      'CONTACT_DETAILS',
    ]);
    expect((await submit(article({ description: withPhone }))).body.rejectionReasons).toEqual([
      'CONTACT_DETAILS',
    ]);
  });
});
