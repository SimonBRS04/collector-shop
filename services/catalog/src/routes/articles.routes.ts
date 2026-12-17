import type { Auth } from '@collector/shared';
import { Router } from 'express';
import { articlesController } from '../controllers/articles.controller.ts';
import type { Database } from '../database.ts';

/** Article routes. Submitting an article is reserved to connected sellers. */
export function articlesRouter(db: Database, { requireAuth, requireRole }: Auth): Router {
  const router = Router();
  const controller = articlesController(db);

  router.post('/articles', requireAuth, requireRole('seller'), controller.submit);

  return router;
}
