import { HttpError } from '@collector/shared';
import type { Database } from '../database.ts';
import { findShopsByOwner, insertShop, type Shop } from '../repositories/shops.repository.ts';

const UNIQUE_VIOLATION = '23505'; // PostgreSQL error code

/** Creates a shop. A seller cannot have two shops with the same name (409). */
export async function createShop(db: Database, ownerId: string, name: string): Promise<Shop> {
  try {
    return await insertShop(db, ownerId, name);
  } catch (error) {
    if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
      throw new HttpError(409, `You already have a shop named "${name}"`);
    }
    throw error;
  }
}

export function listShopsOfSeller(db: Database, ownerId: string): Promise<Shop[]> {
  return findShopsByOwner(db, ownerId);
}
