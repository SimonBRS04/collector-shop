import { validate } from '@collector/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { Database } from '../database.ts';
import { listCategories } from '../repositories/categories.repository.ts';
import { listCatalog } from '../repositories/catalog.repository.ts';

/**
 * Query string of GET /articles. A page holds 20 articles by default and 50 at most:
 * no request can return the whole catalog at once.
 */
export const catalogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  categoryId: z.uuid().optional(),
});

export function catalogController(db: Database) {
  /** GET /articles: the validated articles, for everyone (no account needed). */
  const listArticles: RequestHandler = async (req, res) => {
    const query = validate(catalogQuerySchema, req.query);
    const { items, total } = await listCatalog(db, query);
    res.json({
      // Every seller on Collector is a private seller (shown by the front-end in its language).
      items: items.map((article) => ({
        ...article,
        shop: { ...article.shop, sellerStatus: 'PRIVATE' },
      })),
      page: query.page,
      pageSize: query.pageSize,
      total,
    });
  };

  /** GET /categories: used to filter the catalog and to submit an article. */
  const listAllCategories: RequestHandler = async (_req, res) => {
    res.json({ items: await listCategories(db) });
  };

  return { listArticles, listAllCategories };
}
