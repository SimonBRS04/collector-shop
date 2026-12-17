import type { Database } from '../database.ts';

/** An article as shown in the public catalog: no seller identifier, only the shop. */
export interface CatalogArticle {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  shippingCents: number;
  photos: string[];
  category: { id: string; name: string };
  shop: { id: string; name: string };
  createdAt: Date;
}

export interface CatalogQuery {
  page: number;
  pageSize: number;
  categoryId?: string | undefined;
}

export interface CatalogPage {
  items: CatalogArticle[];
  total: number;
}

// VALIDATED articles only, optionally in one category ($1 is null when there is no filter).
const VISIBLE_ARTICLES = `
  FROM articles a
  JOIN categories c ON c.id = a.category_id
  JOIN shops s ON s.id = a.shop_id
  WHERE a.status = 'VALIDATED' AND ($1::uuid IS NULL OR a.category_id = $1)`;

/**
 * One page of the public catalog, newest first, in two queries whatever the number of
 * articles: the page itself (with categories, shops and photos), and the total count.
 */
export async function listCatalog(db: Database, query: CatalogQuery): Promise<CatalogPage> {
  const categoryId = query.categoryId ?? null;
  const offset = (query.page - 1) * query.pageSize;

  const { rows } = await db.query<CatalogArticle>(
    `SELECT a.id, a.title, a.description,
            a.price_cents AS "priceCents", a.shipping_cents AS "shippingCents",
            COALESCE(
              (SELECT array_agg(p.url ORDER BY p.position) FROM article_photos p WHERE p.article_id = a.id),
              '{}'
            ) AS photos,
            json_build_object('id', c.id, 'name', c.name) AS category,
            json_build_object('id', s.id, 'name', s.name) AS shop,
            a.created_at AS "createdAt"
     ${VISIBLE_ARTICLES}
     ORDER BY a.created_at DESC, a.id
     LIMIT $2 OFFSET $3`,
    [categoryId, query.pageSize, offset],
  );
  const count = await db.query<{ total: number }>(
    `SELECT count(*)::int AS total ${VISIBLE_ARTICLES}`,
    [categoryId],
  );
  return { items: rows, total: count.rows[0]!.total };
}
