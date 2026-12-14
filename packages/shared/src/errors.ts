import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from './logger.ts';

/**
 * An error whose message can safely be shown to the client, with its HTTP status.
 * Example: throw new HttpError(403, 'You can only edit your own articles').
 */
export class HttpError extends Error {
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.details = details;
  }
}

/** Answers 404 for any route that no router handled. Registered after all the routes. */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, `Route ${req.method} ${req.path} not found`));
};

/**
 * Turns every error into a JSON response with the same format: { "error": "...", "details"?: ... }.
 * Unexpected errors are logged in full but answered with a generic message,
 * so that internal details (SQL queries, stack traces) never reach the client.
 * Registered last, after notFoundHandler.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    if (error instanceof HttpError) {
      const body =
        error.details === undefined
          ? { error: error.message }
          : { error: error.message, details: error.details };
      res.status(error.status).json(body);
      return;
    }
    logger.error({ err: error, method: req.method, path: req.path }, 'unexpected error');
    res.status(500).json({ error: 'Internal server error' });
  };
}
