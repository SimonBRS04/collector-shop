import { Router } from 'express';
import { catalogController } from '../controllers/catalog.controller.ts';
import type { Database } from '../database.ts';

/** Public routes: browsing the catalog needs no account (subject requirement). */
export function catalogRouter(db: Database): Router {
  const router = Router();
  const controller = catalogController(db);

  router.get('/articles', controller.listArticles);
  router.get('/categories', controller.listAllCategories);

  return router;
}
