// Public entry point of @collector/shared: services import only from here
// (and from "@collector/shared/testing" in their tests).
export { authConfigSchema, createAuth, currentUser, remoteKeys } from './auth.ts';
export type { Auth, AuthConfig, AuthOptions, AuthUser } from './auth.ts';
export { baseConfigSchema, ConfigError, loadConfig } from './config.ts';
export type { BaseConfig } from './config.ts';
export { createErrorHandler, HttpError, notFoundHandler } from './errors.ts';
export { PRICE_CHANGED } from './events.ts';
export type { PriceChangedEvent } from './events.ts';
export { createLogger } from './logger.ts';
export type { Logger } from './logger.ts';
export { connectBroker, createPublisher, EVENTS_EXCHANGE } from './messaging.ts';
export type { BrokerConnection, Publish } from './messaging.ts';
export { createMetrics } from './metrics.ts';
export { createRateLimiter } from './rate-limit.ts';
export { validate } from './validation.ts';
export type { FieldError } from './validation.ts';
