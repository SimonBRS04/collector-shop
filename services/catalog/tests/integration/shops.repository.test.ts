import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { findShopsByOwner, insertShop } from '../../src/repositories/shops.repository.ts';
import { createTestDatabase, type TestDatabase } from './test-database.ts';

let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database?.drop();
});

beforeEach(async () => {
  await database.pool.query('TRUNCATE shops CASCADE');
});

describe('shops repository', () => {
  it('inserts a shop and returns it with its generated id and date', async () => {
    const shop = await insertShop(database.pool, 'seller-1', 'Vintage');

    expect(shop).toEqual({
      id: expect.any(String),
      ownerId: 'seller-1',
      name: 'Vintage',
      createdAt: expect.any(Date),
    });
  });

  it('finds only the shops of the given seller, oldest first', async () => {
    await insertShop(database.pool, 'seller-1', 'First');
    await insertShop(database.pool, 'seller-2', 'Not mine');
    await insertShop(database.pool, 'seller-1', 'Second');

    const shops = await findShopsByOwner(database.pool, 'seller-1');

    expect(shops.map((shop) => shop.name)).toEqual(['First', 'Second']);
  });
});
