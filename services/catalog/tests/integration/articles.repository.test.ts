import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { insertArticle, type NewArticle } from '../../src/repositories/articles.repository.ts';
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
