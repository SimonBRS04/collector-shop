import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { insertArticle, type NewArticle } from '../../src/repositories/articles.repository.ts';
import { listCatalog } from '../../src/repositories/catalog.repository.ts';
import { insertShop } from '../../src/repositories/shops.repository.ts';
import { createTestDatabase, type TestDatabase } from './test-database.ts';

let database: TestDatabase;
let cards: string;
let figurines: string;
let shopId: string;

beforeAll(async () => {
  database = await createTestDatabase();
  const { rows } = await database.pool.query<{ id: string; name: string }>(
    'SELECT id, name FROM categories',
  );
  const idOf = (name: string) => rows.find((category) => category.name === name)!.id;
  cards = idOf('Cartes à collectionner');
  figurines = idOf('Figurines');
});

afterAll(async () => {
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
  shopId = (await insertShop(database.pool, 'seller-1', 'Le coin Pokémon')).id;
});

function article(title: string, changes: Partial<NewArticle> = {}): NewArticle {
  return {
    shopId,
    categoryId: cards,
    title,
    description: 'A description long enough for the tests.',
    priceCents: 1000,
    shippingCents: 200,
    photos: [],
    status: 'VALIDATED',
    rejectionReasons: [],
    ...changes,
  };
}

describe('public catalog', () => {
  it('lists only the VALIDATED articles, newest first, with the total', async () => {
    await insertArticle(database.pool, article('Oldest'));
    await insertArticle(database.pool, article('Rejected', { status: 'REJECTED' }));
    await insertArticle(database.pool, article('Pending', { status: 'PENDING' }));
    await insertArticle(database.pool, article('Newest'));

    const page = await listCatalog(database.pool, { page: 1, pageSize: 20 });

    expect(page.items.map((item) => item.title)).toEqual(['Newest', 'Oldest']);
    expect(page.total).toBe(2);
  });

  it('returns the requested page only', async () => {
    for (const title of ['A', 'B', 'C', 'D', 'E']) {
      await insertArticle(database.pool, article(title));
    }

    const page = await listCatalog(database.pool, { page: 2, pageSize: 2 });

    expect(page.items.map((item) => item.title)).toEqual(['C', 'B']);
    expect(page.total).toBe(5);
  });

  it('filters by category', async () => {
    await insertArticle(database.pool, article('Booster'));
    await insertArticle(database.pool, article('Figurine 1978', { categoryId: figurines }));

    const page = await listCatalog(database.pool, { page: 1, pageSize: 20, categoryId: figurines });

    expect(page.items.map((item) => item.title)).toEqual(['Figurine 1978']);
    expect(page.total).toBe(1);
  });

  it('gives each article its photos in order, its category and its shop', async () => {
    await insertArticle(
      database.pool,
      article('UPC 151', {
        photos: ['https://img.example/front.jpg', 'https://img.example/back.jpg'],
      }),
    );

    const [item] = (await listCatalog(database.pool, { page: 1, pageSize: 20 })).items;

    expect(item).toMatchObject({
      photos: ['https://img.example/front.jpg', 'https://img.example/back.jpg'],
      category: { id: cards, name: 'Cartes à collectionner' },
      shop: { id: shopId, name: 'Le coin Pokémon' },
    });
  });
});
