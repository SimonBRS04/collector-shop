import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { listCategories } from '../../src/repositories/categories.repository.ts';
import { createTestDatabase, type TestDatabase } from './test-database.ts';

// PostgreSQL error codes checked by the tests.
const UNIQUE_VIOLATION = '23505';
const FOREIGN_KEY_VIOLATION = '23503';
const CHECK_VIOLATION = '23514';

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database?.drop(); // "?" : nothing to drop if the database could not be created
});

beforeEach(async () => {
  // Every test starts from the migrated state: categories only.
  await database.pool.query('TRUNCATE shops, articles, article_photos, price_history CASCADE');
});

async function createShop(ownerId: string, name: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    'INSERT INTO shops (owner_id, name) VALUES ($1, $2) RETURNING id',
    [ownerId, name],
  );
  return rows[0]!.id;
}

async function createArticle(shopId: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    `INSERT INTO articles (shop_id, category_id, title, description, price_cents, shipping_cents)
     SELECT $1, id, 'Figurine', 'A description', 1500, 500 FROM categories WHERE name = 'Figurines'
     RETURNING id`,
    [shopId],
  );
  return rows[0]!.id;
}

describe('categories', () => {
  it('are loaded by the migrations, sorted by name', async () => {
    const names = (await listCategories(database.pool)).map((category) => category.name);

    expect(names).toEqual([
      'Baskets en édition limitée',
      'Cartes à collectionner',
      'Cassettes et vidéo vintage',
      'Figurines',
      'Jeux vidéo rétro',
      'Posters et affiches dédicacés',
      'Vinyles',
    ]);
  });
});

describe('shops', () => {
  it('cannot have the same name twice for one seller', async () => {
    await createShop('seller-1', 'Pokémon corner');

    await expect(createShop('seller-1', 'Pokémon corner')).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
    });
  });

  it('can have the same name for two different sellers', async () => {
    await createShop('seller-1', 'Pokémon corner');

    await expect(createShop('seller-2', 'Pokémon corner')).resolves.toBeTypeOf('string');
  });

  it('cannot be deleted while they contain articles', async () => {
    const shopId = await createShop('seller-1', 'Vintage');
    await createArticle(shopId);

    await expect(
      database.pool.query('DELETE FROM shops WHERE id = $1', [shopId]),
    ).rejects.toMatchObject({ code: FOREIGN_KEY_VIOLATION });
  });
});

describe('articles', () => {
  it('start PENDING, without rejection reasons', async () => {
    const articleId = await createArticle(await createShop('seller-1', 'Vintage'));

    const { rows } = await database.pool.query(
      'SELECT status, rejection_reasons FROM articles WHERE id = $1',
      [articleId],
    );
    expect(rows[0]).toEqual({ status: 'PENDING', rejection_reasons: [] });
  });

  it('only accept the three known statuses', async () => {
    const articleId = await createArticle(await createShop('seller-1', 'Vintage'));

    await expect(
      database.pool.query("UPDATE articles SET status = 'PUBLISHED' WHERE id = $1", [articleId]),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('cannot belong to a shop that does not exist', async () => {
    await expect(createArticle('00000000-0000-0000-0000-000000000000')).rejects.toMatchObject({
      code: FOREIGN_KEY_VIOLATION,
    });
  });

  it('take their photos and price history with them when deleted', async () => {
    const articleId = await createArticle(await createShop('seller-1', 'Vintage'));
    await database.pool.query(
      "INSERT INTO article_photos (article_id, url, position) VALUES ($1, 'https://img.example/1.jpg', 1)",
      [articleId],
    );
    await database.pool.query(
      'INSERT INTO price_history (article_id, old_price_cents, new_price_cents) VALUES ($1, 1500, 1200)',
      [articleId],
    );

    await database.pool.query('DELETE FROM articles WHERE id = $1', [articleId]);

    const { rows } = await database.pool.query(
      'SELECT (SELECT count(*) FROM article_photos) AS photos, (SELECT count(*) FROM price_history) AS prices',
    );
    expect(rows[0]).toEqual({ photos: '0', prices: '0' });
  });
});

describe('photos', () => {
  it.each([
    ['a non-HTTPS link', 'http://img.example/1.jpg'],
    ['a script disguised as a link', 'javascript:alert(1)'],
    ['a link longer than 2048 characters', `https://img.example/${'a'.repeat(2040)}.jpg`],
  ])('refuse %s', async (_label, url) => {
    const articleId = await createArticle(await createShop('seller-1', 'Vintage'));

    await expect(
      database.pool.query(
        'INSERT INTO article_photos (article_id, url, position) VALUES ($1, $2, 1)',
        [articleId, url],
      ),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });
});
