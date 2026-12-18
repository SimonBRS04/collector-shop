// Test helpers, imported only by the test files of the services ("@collector/shared/testing").
// They sign tokens shaped like Keycloak's with keys generated on the fly: no Keycloak needed.
import { existsSync } from 'node:fs';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';

export const TEST_ISSUER = 'http://localhost:8080/realms/collector';
export const TEST_AUDIENCE = 'collector-api';

export interface TestIdentityProvider {
  /** Public keys to give to createAuth, in place of Keycloak's. */
  keys: JWTVerifyGetKey;
  /** A valid access token for this user, with these realm roles. */
  tokenFor: (userId: string, roles: string[]) => Promise<string>;
}

export async function createTestIdentityProvider(): Promise<TestIdentityProvider> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const publicJwk = { ...(await exportJWK(publicKey)), alg: 'RS256', kid: 'test-key' };

  return {
    keys: createLocalJWKSet({ keys: [publicJwk] }),
    tokenFor: (userId, roles) =>
      new SignJWT({ realm_access: { roles } })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setSubject(userId)
        .setIssuer(TEST_ISSUER)
        .setAudience(TEST_AUDIENCE)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey),
  };
}

/**
 * Address of the RabbitMQ used by the integration tests. The pipeline provides TEST_RABBITMQ_URL.
 * Locally, it is built from the .env file of the development environment (npm run dev:up).
 */
export function testBrokerUrl(): string {
  if (process.env.TEST_RABBITMQ_URL) return process.env.TEST_RABBITMQ_URL;
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { RABBITMQ_USER, RABBITMQ_PASSWORD } = process.env;
  if (!RABBITMQ_USER || !RABBITMQ_PASSWORD) {
    throw new Error(
      'No test broker: set TEST_RABBITMQ_URL, or run "npm run env:init" then "npm run dev:up"',
    );
  }
  return `amqp://${encodeURIComponent(RABBITMQ_USER)}:${encodeURIComponent(RABBITMQ_PASSWORD)}@localhost:5672`;
}
