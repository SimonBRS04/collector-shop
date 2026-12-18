import { authConfigSchema, baseConfigSchema, loadConfig } from '@collector/shared';
import { z } from 'zod';

/** Environment variables of the catalog service. The service refuses to start if one is invalid. */
export const configSchema = baseConfigSchema
  .extend({
    DATABASE_URL: z.url(), // e.g. postgres://catalog:<password>@postgres:5432/catalog
    RABBITMQ_URL: z.url(), // e.g. amqp://collector:<password>@rabbitmq:5672
  })
  .extend(authConfigSchema.shape); // KEYCLOAK_ISSUER, KEYCLOAK_JWKS_URL, KEYCLOAK_AUDIENCE

export type Config = z.infer<typeof configSchema>;

export function loadCatalogConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return loadConfig(configSchema, env);
}
