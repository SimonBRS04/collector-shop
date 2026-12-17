import type { Database } from '../database.ts';

export interface Shop {
  id: string;
  ownerId: string;
  name: string;
  createdAt: Date;
}

// Column names are converted to the camelCase used in the code.
const SHOP_COLUMNS = 'id, owner_id AS "ownerId", name, created_at AS "createdAt"';

export async function insertShop(db: Database, ownerId: string, name: string): Promise<Shop> {
  const { rows } = await db.query<Shop>(
    `INSERT INTO shops (owner_id, name) VALUES ($1, $2) RETURNING ${SHOP_COLUMNS}`,
    [ownerId, name],
  );
  return rows[0]!;
}

/** The shops of one seller, oldest first. */
export async function findShopsByOwner(db: Database, ownerId: string): Promise<Shop[]> {
  const { rows } = await db.query<Shop>(
    `SELECT ${SHOP_COLUMNS} FROM shops WHERE owner_id = $1 ORDER BY created_at, name`,
    [ownerId],
  );
  return rows;
}

export async function findShopById(db: Database, id: string): Promise<Shop | undefined> {
  const { rows } = await db.query<Shop>(`SELECT ${SHOP_COLUMNS} FROM shops WHERE id = $1`, [id]);
  return rows[0];
}
