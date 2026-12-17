import type { Database } from '../database.ts';
import type { RejectionReason } from '../services/article-control.rules.ts';

export type ArticleStatus = 'PENDING' | 'VALIDATED' | 'REJECTED';

export interface NewArticle {
  shopId: string;
  categoryId: string;
  title: string;
  description: string;
  priceCents: number;
  shippingCents: number;
  photos: string[];
  status: ArticleStatus;
  rejectionReasons: RejectionReason[];
}

export interface Article extends NewArticle {
  id: string;
  createdAt: Date;
}

/**
 * Saves an article and its photos in a single transaction: either everything is saved,
 * or nothing (no article without its photos if a photo is refused).
 */
export async function insertArticle(db: Database, article: NewArticle): Promise<Article> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; createdAt: Date }>(
      `INSERT INTO articles
         (shop_id, category_id, title, description, price_cents, shipping_cents, status, rejection_reasons)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, created_at AS "createdAt"`,
      [
        article.shopId,
        article.categoryId,
        article.title,
        article.description,
        article.priceCents,
        article.shippingCents,
        article.status,
        article.rejectionReasons,
      ],
    );
    const { id, createdAt } = rows[0]!;
    for (const [index, url] of article.photos.entries()) {
      await client.query(
        'INSERT INTO article_photos (article_id, url, position) VALUES ($1, $2, $3)',
        [id, url, index + 1],
      );
    }
    await client.query('COMMIT');
    return { ...article, id, createdAt };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release(); // always give the connection back to the pool
  }
}
