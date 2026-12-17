// Entry point: reads the configuration, connects to the database and starts listening.
// Kept minimal on purpose: the behaviour is in app.ts, which the tests cover.
import { createAuth, createLogger, remoteKeys } from '@collector/shared';
import { createApp } from './app.ts';
import { loadCatalogConfig } from './config/config.ts';
import { createPool } from './database.ts';

const config = loadCatalogConfig();
const logger = createLogger('catalog', config.LOG_LEVEL);
const pool = createPool(config.DATABASE_URL);
const auth = createAuth({
  issuer: config.KEYCLOAK_ISSUER,
  audience: config.KEYCLOAK_AUDIENCE,
  keys: remoteKeys(config.KEYCLOAK_JWKS_URL),
});
const app = createApp({ db: pool, logger, auth, rateLimitPerMinute: config.RATE_LIMIT_PER_MINUTE });

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'catalog service started');
});

// Kubernetes sends SIGTERM before stopping a pod: finish the requests in progress, then exit.
function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  server.close(() => {
    void pool.end().then(() => process.exit(0));
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
