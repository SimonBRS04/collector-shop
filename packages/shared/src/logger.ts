import { pino, type DestinationStream, type Logger } from 'pino';

export type { Logger };

/**
 * Creates a structured JSON logger tagged with the service name.
 * The Authorization header is always redacted: access tokens must never appear in logs.
 * The destination parameter is only used by tests; services log to standard output.
 */
export function createLogger(
  service: string,
  level: string = 'info',
  destination?: DestinationStream,
): Logger {
  const options = {
    name: service,
    level,
    redact: ['req.headers.authorization'],
  };
  return destination ? pino(options, destination) : pino(options);
}
