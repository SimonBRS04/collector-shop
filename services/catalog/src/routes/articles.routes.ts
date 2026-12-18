import type { Auth, Publish } from '@collector/shared';
import { Router } from 'express';
import { articlesController } from '../controllers/articles.controller.ts';
import type { Database } from '../database.ts';

/** Article routes, reserved to connected sellers. */
export function articlesRouter(
  db: Database,
  { requireAuth, requireRole }: Auth,
  publish: Publish,
): Router {
  const router = Router();
  const controller = articlesController(db, publish);

  router.post('/articles', requireAuth, requireRole('seller'), controller.submit);
  router.patch('/articles/:id/price', requireAuth, requireRole('seller'), controller.updatePrice);

  return router;
}
