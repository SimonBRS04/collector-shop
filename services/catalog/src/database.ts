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

/** A connection running a transaction: the queries made through it are committed together. */
export type Transaction = pg.PoolClient;

/**
 * Runs some work in a single transaction: either all its changes are saved, or none.
 * If the work throws, everything is cancelled (ROLLBACK) and the error is passed on.
 */
export async function withTransaction<T>(
  db: Database,
  work: (tx: Transaction) => Promise<T>,
): Promise<T> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release(); // always give the connection back to the pool
  }
}
