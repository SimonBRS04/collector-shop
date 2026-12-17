import pg from 'pg';

/**
 * The connection pool shared by the whole service.
 * Queries are always parameterised ($1, $2...): values never end up inside the SQL text.
 */
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}

/** The part of the pool the routes rely on: lets the tests replace the database with a fake. */
export type Database = Pick<pg.Pool, 'query'>;
