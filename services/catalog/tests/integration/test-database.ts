// Gives each test file its own empty copy of the catalog database, on a real PostgreSQL:
// a temporary schema is created, the migrations are applied to it, and it is dropped at the end.
// The development data is never touched.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import pg from 'pg';

// fileURLToPath, not .pathname: correct on Windows and with spaces in the folder name.
const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

/**
 * The pipeline provides TEST_DATABASE_URL. Locally, the URL is built from the .env file of the
 * development environment (npm run dev:up must be running).
 */
function testDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  if (existsSync('.env')) process.loadEnvFile('.env');
  const password = process.env.CATALOG_DB_PASSWORD;
  if (!password) {
    throw new Error(
      'No test database: set TEST_DATABASE_URL, or run "npm run env:init" then "npm run dev:up"',
    );
  }
  return `postgres://catalog:${encodeURIComponent(password)}@localhost:5432/catalog`;
}

export interface TestDatabase {
  pool: pg.Pool;
  drop: () => Promise<void>;
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const databaseUrl = testDatabaseUrl();
  const schema = `test_${randomUUID().replaceAll('-', '')}`;

  await runner({
    databaseUrl,
    dir: MIGRATIONS_DIR,
    direction: 'up',
    migrationsTable: 'pgmigrations',
    schema,
    createSchema: true,
    // The migration lock is shared by the whole database: test files that run in parallel would
    // block each other. Each test file migrates its own schema, so the lock is not needed here
    // (the real migrations, npm run migrate, keep it).
    noLock: true,
    log: () => {}, // keep the test output readable
  });

  const pool = new pg.Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}` });
  return {
    pool,
    drop: async () => {
      await pool.query(`DROP SCHEMA ${schema} CASCADE`);
      await pool.end();
    },
  };
}
