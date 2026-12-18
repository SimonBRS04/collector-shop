import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { withTransaction } from '../../src/database.ts';
import {
  findArticlePriceForUpdate,
  insertArticle,
  savePriceChange,
  type NewArticle,
} from '../../src/repositories/articles.repository.ts';
import { insertShop } from '../../src/repositories/shops.repository.ts';
import { createTestDatabase, type TestDatabase } from './test-database.ts';

let database: TestDatabase;
let article: NewArticle;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
  const shop = await insertShop(database.pool, 'seller-1', 'Vintage');
  const { rows } = await database.pool.query<{ id: string }>(
    "SELECT id FROM categories WHERE name = 'Cartes à collectionner'",
  );
  article = {
    shopId: shop.id,
    categoryId: rows[0]!.id,
    title: 'Aventures Ensemble — booster',
    description: 'One sealed booster.',
    priceCents: 650,
    shippingCents: 200,
    photos: ['https://img.example/front.jpg', 'https://img.example/back.jpg'],
    status: 'VALIDATED',
    rejectionReasons: [],
  };
});

describe('articles repository', () => {
  it('saves the article and its photos in order', async () => {
    const saved = await insertArticle(database.pool, article);

    const { rows } = await database.pool.query(
      'SELECT url, position FROM article_photos WHERE article_id = $1 ORDER BY position',
      [saved.id],
    );
    expect(rows).toEqual([
      { url: 'https://img.example/front.jpg', position: 1 },
      { url: 'https://img.example/back.jpg', position: 2 },
    ]);
  });

  it('saves the rejection reasons', async () => {
    const saved = await insertArticle(database.pool, {
      ...article,
      status: 'REJECTED',
      rejectionReasons: ['NO_PHOTO', 'INVALID_PRICE'],
      photos: [],
    });

    const { rows } = await database.pool.query(
      'SELECT status, rejection_reasons FROM articles WHERE id = $1',
      [saved.id],
    );
    expect(rows[0]).toEqual({
      status: 'REJECTED',
      rejection_reasons: ['NO_PHOTO', 'INVALID_PRICE'],
    });
  });

  it('saves nothing when a photo is refused (single transaction)', async () => {
    await expect(
      insertArticle(database.pool, {
        ...article,
        photos: ['https://ok.example/1.jpg', 'http://ko.example/2.jpg'],
      }),
    ).rejects.toThrow();

    const { rows } = await database.pool.query('SELECT count(*) AS count FROM articles');
    expect(rows[0]).toEqual({ count: '0' });
  });
});

describe('price change (US-B2)', () => {
  it('reads the price, the title and the seller of an article', async () => {
    const saved = await insertArticle(database.pool, article);

    const found = await withTransaction(database.pool, (tx) =>
      findArticlePriceForUpdate(tx, saved.id),
    );

    expect(found).toEqual({
      id: saved.id,
      title: 'Aventures Ensemble — booster',
      priceCents: 650,
      sellerId: 'seller-1',
    });
  });

  it('finds nothing for an unknown article', async () => {
    const found = await withTransaction(database.pool, (tx) =>
      findArticlePriceForUpdate(tx, '00000000-0000-4000-8000-000000000000'),
    );

    expect(found).toBeUndefined();
  });

  it('saves the new price and the history line together', async () => {
    const saved = await insertArticle(database.pool, article);

    const changedAt = await withTransaction(database.pool, (tx) =>
      savePriceChange(tx, saved.id, 650, 500),
    );

    const price = await database.pool.query('SELECT price_cents FROM articles WHERE id = $1', [
      saved.id,
    ]);
    const history = await database.pool.query(
      'SELECT old_price_cents, new_price_cents, changed_at FROM price_history WHERE article_id = $1',
      [saved.id],
    );
    expect(price.rows[0]).toEqual({ price_cents: 500 });
    expect(history.rows).toEqual([
      { old_price_cents: 650, new_price_cents: 500, changed_at: changedAt },
    ]);
  });
});
