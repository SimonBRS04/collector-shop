// Entry point: reads the configuration, connects to the database and RabbitMQ, starts listening.
// Kept minimal on purpose: the behaviour is in app.ts, which the tests cover.
import {
  connectBroker,
  createAuth,
  createLogger,
  createPublisher,
  remoteKeys,
} from '@collector/shared';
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

const broker = await connectBroker(config.RABBITMQ_URL);
let stopping = false;
// Connection to RabbitMQ lost: stop, and let Docker or Kubernetes restart the service,
// which reconnects at startup. Simpler and safer than reconnecting inside the process.
broker.on('error', (error: unknown) => logger.error({ err: error }, 'RabbitMQ connection error'));
broker.on('close', () => {
  if (stopping) return;
  logger.error('RabbitMQ connection lost, exiting');
  process.exit(1);
});
const publish = await createPublisher(broker, logger);

const app = createApp({
  db: pool,
  logger,
  auth,
  rateLimitPerMinute: config.RATE_LIMIT_PER_MINUTE,
  publish,
});

const server = app.listen(config.PORT, () => {
  logger.info({ port: config.PORT }, 'catalog service started');
});

// Kubernetes sends SIGTERM before stopping a pod: finish the requests in progress, then exit.
function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  stopping = true;
  server.close(() => {
    void broker
      .close()
      .then(() => pool.end())
      .then(() => process.exit(0));
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
