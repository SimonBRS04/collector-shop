// Test helpers, imported only by the test files of the services ("@collector/shared/testing").
// They sign tokens shaped like Keycloak's with keys generated on the fly: no Keycloak needed.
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
