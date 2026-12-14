import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey } from 'jose';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  authConfigSchema,
  createAuth,
  createErrorHandler,
  currentUser,
  loadConfig,
  remoteKeys,
  type Logger,
} from '../src/index.ts';

const ISSUER = 'http://localhost:8080/realms/collector';
const AUDIENCE = 'collector-api';

// Keys generated for the tests: no Keycloak needed. The second pair plays an attacker's key.
let privateKey: CryptoKey;
let attackerKey: CryptoKey;
let app: express.Express;

beforeAll(async () => {
  const keyPair = await generateKeyPair('RS256');
  privateKey = keyPair.privateKey;
  attackerKey = (await generateKeyPair('RS256')).privateKey;
  const publicJwk = { ...(await exportJWK(keyPair.publicKey)), alg: 'RS256', kid: 'test-key' };

  const { requireAuth, requireRole } = createAuth({
    issuer: ISSUER,
    audience: AUDIENCE,
    keys: createLocalJWKSet({ keys: [publicJwk] }),
  });
  app = express();
  app.get('/me', requireAuth, (_req, res) => {
    res.json(currentUser(res));
  });
  app.get('/seller', requireAuth, requireRole('seller'), (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/unprotected', (_req, res) => {
    res.json(currentUser(res));
  });
  app.use(createErrorHandler({ error: vi.fn() } as unknown as Logger));
});

interface TokenOptions {
  /** null: no realm_access claim at all, like a user without any realm role. */
  roles?: string[] | null;
  issuer?: string;
  audience?: string;
  expiresIn?: string;
  key?: CryptoKey;
}

/** Signs a token shaped like Keycloak's; each option breaks one property for a test. */
function token(options: TokenOptions = {}) {
  const roles = options.roles === undefined ? ['buyer'] : options.roles;
  return new SignJWT(roles === null ? {} : { realm_access: { roles } })
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setSubject('user-42')
    .setIssuer(options.issuer ?? ISSUER)
    .setAudience(options.audience ?? AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? '5m')
    .sign(options.key ?? privateKey);
}

describe('requireAuth', () => {
  it('lets a valid token through and exposes the user', async () => {
    const response = await request(app)
      .get('/me')
      .set('Authorization', `Bearer ${await token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: 'user-42', roles: ['buyer'] });
  });

  it('gives no role to a user without realm roles', async () => {
    const response = await request(app)
      .get('/me')
      .set('Authorization', `Bearer ${await token({ roles: null })}`);

    expect(response.status).toBe(200);
    expect(response.body.roles).toEqual([]);
  });

  it('answers 401 without a token', async () => {
    const response = await request(app).get('/me');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Missing bearer token' });
  });

  it.each([
    ['a token signed by another key', () => token({ key: attackerKey })],
    ['an expired token', () => token({ expiresIn: '-1m' })],
    ['a token for another audience', () => token({ audience: 'other-api' })],
    ['a token from another issuer', () => token({ issuer: 'http://evil.example/realms/x' })],
    ['a malformed token', async () => 'not-a-jwt'],
  ])('answers 401 for %s', async (_label, makeToken) => {
    const response = await request(app)
      .get('/me')
      .set('Authorization', `Bearer ${await makeToken()}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Invalid or expired token' });
  });
});

describe('requireRole', () => {
  it('lets a user with the role through', async () => {
    const response = await request(app)
      .get('/seller')
      .set('Authorization', `Bearer ${await token({ roles: ['buyer', 'seller'] })}`);

    expect(response.status).toBe(200);
  });

  it('answers 403 when the role is missing', async () => {
    const response = await request(app)
      .get('/seller')
      .set('Authorization', `Bearer ${await token({ roles: ['buyer'] })}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: 'Role "seller" required' });
  });
});

describe('currentUser', () => {
  it('answers 401 on a route that forgot requireAuth', async () => {
    const response = await request(app).get('/unprotected');

    expect(response.status).toBe(401);
  });
});

describe('remoteKeys', () => {
  it('builds a key source without contacting Keycloak until a token is checked', () => {
    expect(
      remoteKeys('http://keycloak:8080/realms/collector/protocol/openid-connect/certs'),
    ).toBeTypeOf('function');
  });
});

describe('authConfigSchema', () => {
  it('refuses to start without the Keycloak URLs', () => {
    expect(() => loadConfig(authConfigSchema, {})).toThrow(/KEYCLOAK_ISSUER/);
  });

  it('uses collector-api as the default audience', () => {
    const config = loadConfig(authConfigSchema, {
      KEYCLOAK_ISSUER: ISSUER,
      KEYCLOAK_JWKS_URL: 'http://keycloak:8080/realms/collector/protocol/openid-connect/certs',
    });

    expect(config.KEYCLOAK_AUDIENCE).toBe(AUDIENCE);
  });
});
