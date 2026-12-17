import type { Database } from '../database.ts';

export interface Category {
  id: string;
  name: string;
}

/** All the categories, sorted by name. */
export async function listCategories(db: Database): Promise<Category[]> {
  const { rows } = await db.query<Category>('SELECT id, name FROM categories ORDER BY name');
  return rows;
}

export async function categoryExists(db: Database, id: string): Promise<boolean> {
  const { rowCount } = await db.query('SELECT 1 FROM categories WHERE id = $1', [id]);
  return rowCount === 1;
}
