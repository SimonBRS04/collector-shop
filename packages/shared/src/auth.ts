import type { RequestHandler, Response } from 'express';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import { HttpError } from './errors.ts';

/**
 * Environment variables of a service that checks Keycloak tokens. Two URLs are needed because
 * the issuer is the public address written in the token, while the keys are fetched through
 * the internal network (e.g. http://keycloak:8080/...).
 */
export const authConfigSchema = z.object({
  KEYCLOAK_ISSUER: z.url(),
  KEYCLOAK_JWKS_URL: z.url(),
  KEYCLOAK_AUDIENCE: z.string().min(1).default('collector-api'),
});

export type AuthConfig = z.infer<typeof authConfigSchema>;

/** The authenticated user, as the routes see it. */
export interface AuthUser {
  id: string;
  roles: string[];
}

export interface AuthOptions {
  issuer: string;
  audience: string;
  /** Public keys used to check the token signature (Keycloak's in production, local ones in tests). */
  keys: JWTVerifyGetKey;
}

/** Keycloak's public keys, fetched from its JWKS endpoint and cached by jose. */
export function remoteKeys(jwksUrl: string): JWTVerifyGetKey {
  return createRemoteJWKSet(new URL(jwksUrl));
}

/** The claims we rely on. Keycloak puts the realm roles in realm_access.roles. */
const claimsSchema = z.object({
  sub: z.string().min(1),
  realm_access: z.object({ roles: z.array(z.string()) }).optional(),
});

/**
 * Builds the two middlewares that protect the routes:
 *   router.post('/articles', requireAuth, requireRole('seller'), createArticle);
 */
export function createAuth(options: AuthOptions) {
  /** Answers 401 unless the request carries a valid token: signature, issuer, audience, expiry. */
  const requireAuth: RequestHandler = async (req, res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      next(new HttpError(401, 'Missing bearer token'));
      return;
    }
    try {
      const { payload } = await jwtVerify(header.slice('Bearer '.length), options.keys, {
        issuer: options.issuer,
        audience: options.audience,
      });
      const claims = claimsSchema.parse(payload);
      const user: AuthUser = { id: claims.sub, roles: claims.realm_access?.roles ?? [] };
      res.locals.user = user;
      next();
    } catch {
      // The reason (expired, bad signature...) is not sent back: it would help an attacker.
      next(new HttpError(401, 'Invalid or expired token'));
    }
  };

  /** Answers 403 unless the authenticated user has the role. Placed after requireAuth. */
  function requireRole(role: string): RequestHandler {
    return (_req, res, next) => {
      if (!currentUser(res).roles.includes(role)) {
        next(new HttpError(403, `Role "${role}" required`));
        return;
      }
      next();
    };
  }

  return { requireAuth, requireRole };
}

/** The two middlewares built by createAuth, as passed to the routes. */
export type Auth = ReturnType<typeof createAuth>;

/** Returns the user set by requireAuth. Answers 401 if the route was not protected by it. */
export function currentUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) {
    throw new HttpError(401, 'Authentication required');
  }
  return user;
}
