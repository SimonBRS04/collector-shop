import { HttpError } from '@collector/shared';
import { Router } from 'express';
import type { Database } from '../database.ts';

/**
 * Probes used by Kubernetes:
 * - live: the process answers (otherwise it is restarted);
 * - ready: the database answers too (otherwise no traffic is sent to this instance).
 */
export function healthRouter(db: Database): Router {
  const router = Router();

  router.get('/health/live', (_req, res) => {
    res.json({ status: 'UP' });
  });

  router.get('/health/ready', async (_req, res) => {
    try {
      await db.query('SELECT 1');
    } catch {
      throw new HttpError(503, 'Database unavailable');
    }
    res.json({ status: 'UP' });
  });

  return router;
}
