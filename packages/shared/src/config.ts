import { z } from 'zod';

/**
 * Settings every service needs. Each service extends this schema with its own variables,
 * for example: baseConfigSchema.extend({ DATABASE_URL: z.string().url() }).
 */
export const baseConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  // Requests allowed per minute and per client; raised for the load tests (see the test strategy).
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(600),
});

export type BaseConfig = z.infer<typeof baseConfigSchema>;

/** Raised at startup when an environment variable is missing or invalid. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/**
 * Reads and validates the environment variables against a schema.
 * A service refuses to start with an explicit message instead of failing later at runtime.
 */
export function loadConfig<Schema extends z.ZodType>(
  schema: Schema,
  env: NodeJS.ProcessEnv = process.env,
): z.infer<Schema> {
  const result = schema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new ConfigError(`Invalid configuration: ${details}`);
  }
  return result.data;
}
