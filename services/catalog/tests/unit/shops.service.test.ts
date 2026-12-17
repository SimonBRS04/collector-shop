import { HttpError } from '@collector/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Database } from '../../src/database.ts';
import { createShop } from '../../src/services/shops.service.ts';

/** A fake database whose INSERT fails with the given error. */
function failingDb(error: unknown): Database {
  return { query: vi.fn().mockRejectedValue(error) } as unknown as Database;
}

describe('createShop', () => {
  it('turns a duplicate name (PostgreSQL unique violation) into a 409', async () => {
    const promise = createShop(failingDb({ code: '23505' }), 'seller-1', 'Vintage');

    await expect(promise).rejects.toBeInstanceOf(HttpError);
    await expect(promise).rejects.toMatchObject({ status: 409 });
  });

  it('lets any other database error through, to be answered as a 500', async () => {
    const outage = new Error('connection lost');

    await expect(createShop(failingDb(outage), 'seller-1', 'Vintage')).rejects.toBe(outage);
  });
});
