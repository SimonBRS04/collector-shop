import pg from 'pg';

/**
 * The connection pool shared by the whole service.
 * Queries are always parameterised ($1, $2...): values never end up inside the SQL text.
 */
export function createPool(connectionString: string): pg.Pool {
  return new pg.Pool({ connectionString, max: 10 });
}

/**
 * The part of the pool the code relies on: lets the tests replace the database with a fake.
 * query: one statement; connect: a dedicated connection, for transactions.
 */
export type Database = Pick<pg.Pool, 'query' | 'connect'>;
