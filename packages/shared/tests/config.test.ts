import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { baseConfigSchema, ConfigError, loadConfig } from '../src/index.ts';

describe('loadConfig', () => {
  it('applies the default values when variables are not set', () => {
    const config = loadConfig(baseConfigSchema, {});

    expect(config).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      RATE_LIMIT_PER_MINUTE: 600,
    });
  });

  it('converts the port from text to a number', () => {
    const config = loadConfig(baseConfigSchema, { PORT: '8080' });

    expect(config.PORT).toBe(8080);
  });

  it.each(['0', '65536', 'abc'])('rejects the invalid port "%s"', (port) => {
    expect(() => loadConfig(baseConfigSchema, { PORT: port })).toThrow(ConfigError);
  });

  it('accepts the port limits 1 and 65535', () => {
    expect(loadConfig(baseConfigSchema, { PORT: '1' }).PORT).toBe(1);
    expect(loadConfig(baseConfigSchema, { PORT: '65535' }).PORT).toBe(65535);
  });

  it('names the faulty variable in the error message', () => {
    const serviceSchema = baseConfigSchema.extend({ DATABASE_URL: z.url() });

    expect(() => loadConfig(serviceSchema, {})).toThrow(/DATABASE_URL/);
  });
});
