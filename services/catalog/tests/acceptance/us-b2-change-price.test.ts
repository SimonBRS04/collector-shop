// US-B2 — As a seller, I want to change the price of my article to adjust it to the market.
// Each test is one acceptance criterion, played on the real application, database and RabbitMQ.
import {
  connectBroker,
  createAuth,
  createPublisher,
  EVENTS_EXCHANGE,
  PRICE_CHANGED,
  type BrokerConnection,
  type Logger,
} from '@collector/shared';
import {
  createTestIdentityProvider,
  TEST_AUDIENCE,
  TEST_ISSUER,
  testBrokerUrl,
  type TestIdentityProvider,
} from '@collector/shared/testing';
import type express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import { createTestDatabase, type TestDatabase } from '../integration/test-database.ts';

type Channel = Awaited<ReturnType<BrokerConnection['createChannel']>>;

let database: TestDatabase;
let identity: TestIdentityProvider;
let broker: BrokerConnection;
let channel: Channel;
let queue: string; // receives a copy of every PriceChanged event, like the real consumers
let app: express.Express;
let articleId: string;
const logger = { error: vi.fn() } as unknown as Logger;

beforeAll(async () => {
  database = await createTestDatabase();
  identity = await createTestIdentityProvider();
  broker = await connectBroker(testBrokerUrl());
  const publish = await createPublisher(broker, logger);
  channel = await broker.createChannel();
  queue = (await channel.assertQueue('', { exclusive: true })).queue;
  await channel.bindQueue(queue, EVENTS_EXCHANGE, PRICE_CHANGED);
  const auth = createAuth({ issuer: TEST_ISSUER, audience: TEST_AUDIENCE, keys: identity.keys });
  app = createApp({ db: database.pool, logger, auth, rateLimitPerMinute: 1000, publish });
});

afterAll(async () => {
  await broker?.close();
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
  await channel.purgeQueue(queue);
  articleId = await createArticle(14990);
});

/** Creates a shop and a validated article for seller-1, through the API. */
async function createArticle(priceCents: number): Promise<string> {
  const token = await identity.tokenFor('seller-1', ['seller']);
  const shop = await request(app)
    .post('/shops')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Le coin Pokémon' });
  const { rows } = await database.pool.query<{ id: string }>('SELECT id FROM categories LIMIT 1');
  const article = await request(app)
    .post('/articles')
    .set('Authorization', `Bearer ${token}`)
    .send({
      shopId: shop.body.id,
      categoryId: rows[0]!.id,
      title: 'Pokémon 151 — Ultra Premium Collection',
      description: 'Sealed box, never opened, bought at release and stored away from light.',
      priceCents,
      shippingCents: 800,
      photos: ['https://img.example/upc-151.jpg'],
    });
  return article.body.id;
}

async function changePrice(body: object, id = articleId, userId = 'seller-1', roles = ['seller']) {
  return request(app)
    .patch(`/articles/${id}/price`)
    .set('Authorization', `Bearer ${await identity.tokenFor(userId, roles)}`)
    .send(body);
}

async function currentPrice(): Promise<number> {
  const { rows } = await database.pool.query<{ price_cents: number }>(
    'SELECT price_cents FROM articles WHERE id = $1',
    [articleId],
  );
  return rows[0]!.price_cents;
}

async function priceHistory() {
  const { rows } = await database.pool.query(
    'SELECT old_price_cents, new_price_cents, changed_at FROM price_history WHERE article_id = $1 ORDER BY changed_at',
    [articleId],
  );
  return rows;
}

/** The events received by the test queue so far. */
async function receivedEvents() {
  const events = [];
  for (let message = await channel.get(queue); message; message = await channel.get(queue)) {
    events.push(JSON.parse(message.content.toString()));
    channel.ack(message);
  }
  return events;
}

describe('US-B2 — change the price of an article', () => {
  it('US-B2: the owner changes the price, the new price is saved (200)', async () => {
    const response = await changePrice({ priceCents: 12000 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: articleId, priceCents: 12000 });
    expect(await currentPrice()).toBe(12000);
  });

  it('US-B2: another seller is refused (403) and the price does not change', async () => {
    const response = await changePrice({ priceCents: 12000 }, articleId, 'seller-2');

    expect(response.status).toBe(403);
    expect(await currentPrice()).toBe(14990);
  });

  it('US-B2: every change is kept in the history (old price, new price, date)', async () => {
    await changePrice({ priceCents: 12000 });
    await changePrice({ priceCents: 13000 });

    const history = await priceHistory();
    expect(history).toMatchObject([
      { old_price_cents: 14990, new_price_cents: 12000 },
      { old_price_cents: 12000, new_price_cents: 13000 },
    ]);
    expect(history[0].changed_at).toBeInstanceOf(Date);
  });

  it('US-B2: a PriceChanged event is published to RabbitMQ and confirmed by the broker', async () => {
    await changePrice({ priceCents: 12000 });

    const events = await receivedEvents();
    expect(events).toEqual([
      {
        eventId: expect.any(String),
        type: 'PriceChanged',
        occurredAt: expect.any(String),
        articleId,
        title: 'Pokémon 151 — Ultra Premium Collection',
        sellerId: 'seller-1',
        oldPriceCents: 14990,
        newPriceCents: 12000,
      },
    ]);
  });

  it('US-B2: the same price again changes nothing (no history line, no event)', async () => {
    const response = await changePrice({ priceCents: 14990 });

    expect(response.status).toBe(200);
    expect(await priceHistory()).toEqual([]);
    expect(await receivedEvents()).toEqual([]);
  });

  it('US-B2: if RabbitMQ does not confirm, nothing changes and the seller gets 503', async () => {
    const auth = createAuth({ issuer: TEST_ISSUER, audience: TEST_AUDIENCE, keys: identity.keys });
    const brokerDown = vi.fn().mockRejectedValue(new Error('Event not confirmed by the broker'));
    const appBrokerDown = createApp({
      db: database.pool,
      logger,
      auth,
      rateLimitPerMinute: 1000,
      publish: brokerDown,
    });

    const response = await request(appBrokerDown)
      .patch(`/articles/${articleId}/price`)
      .set('Authorization', `Bearer ${await identity.tokenFor('seller-1', ['seller'])}`)
      .send({ priceCents: 12000 });

    expect(response.status).toBe(503);
    expect(await currentPrice()).toBe(14990);
    expect(await priceHistory()).toEqual([]);
  });

  it('US-B2: an invalid price gives 400, an unknown article 404, no token 401', async () => {
    expect((await changePrice({ priceCents: 0 })).status).toBe(400);
    expect((await changePrice({ priceCents: 12000 }, 'not-a-uuid')).status).toBe(400);
    expect(
      (await changePrice({ priceCents: 12000 }, '00000000-0000-4000-8000-000000000000')).status,
    ).toBe(404);
    expect((await request(app).patch(`/articles/${articleId}/price`).send({})).status).toBe(401);
  });
});
