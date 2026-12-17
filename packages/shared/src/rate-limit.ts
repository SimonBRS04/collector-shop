import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from './errors.ts';

/**
 * Limits each client (IP address) to a number of requests per minute, to protect the service
 * and its database against floods (denial of service). Beyond the limit: 429, in the usual
 * JSON error format. The RateLimit headers tell the client when it can retry.
 */
export function createRateLimiter(limitPerMinute: number): RequestHandler {
  return rateLimit({
    windowMs: 60_000,
    limit: limitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new HttpError(429, 'Too many requests, please retry later'));
    },
  });
}
