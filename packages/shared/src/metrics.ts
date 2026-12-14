import type { Request, RequestHandler } from 'express';
import { collectDefaultMetrics, Histogram, Registry } from '@prometheus-io/client';

/**
 * Builds the Prometheus metrics of a service:
 *   app.use(metricsMiddleware);          // first, so every request is measured
 *   app.get('/metrics', metricsHandler); // scraped by Prometheus
 */
export function createMetrics(service: string) {
  const registry = new Registry();
  registry.setDefaultLabels({ service });
  // CPU, memory, event loop lag... of the Node.js process.
  collectDefaultMetrics({ register: registry });

  // Buckets around 0.5 s, the p95 target of the load tests.
  const httpDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of the HTTP requests, by method, route and status code',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [registry],
  });

  const metricsMiddleware: RequestHandler = (req, res, next) => {
    const stopTimer = httpDuration.startTimer();
    res.on('finish', () => {
      stopTimer({ method: req.method, route: routeOf(req), status: String(res.statusCode) });
    });
    next();
  };

  const metricsHandler: RequestHandler = async (_req, res) => {
    res.type(registry.contentType).send(await registry.metrics());
  };

  return { metricsMiddleware, metricsHandler, registry };
}

/**
 * The route pattern ("/api/articles/:id"), not the real path ("/api/articles/42"):
 * one series per route instead of one per article, which would overload Prometheus.
 */
function routeOf(req: Request): string {
  const pattern: unknown = req.route?.path;
  return typeof pattern === 'string' ? req.baseUrl + pattern : 'unmatched';
}
