import type { Auth } from '@collector/shared';
import { Router } from 'express';
import { shopsController } from '../controllers/shops.controller.ts';
import type { Database } from '../database.ts';

/** Shop routes: reserved to connected users with the "seller" role. */
export function shopsRouter(db: Database, { requireAuth, requireRole }: Auth): Router {
  const router = Router();
  const controller = shopsController(db);

  router.post('/shops', requireAuth, requireRole('seller'), controller.create);
  router.get('/shops/mine', requireAuth, requireRole('seller'), controller.listMine);

  return router;
}
