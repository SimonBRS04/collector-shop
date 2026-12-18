import { withTransaction, type Database, type Transaction } from '../database.ts';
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
  return withTransaction(db, async (tx) => {
    const { rows } = await tx.query<{ id: string; createdAt: Date }>(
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
      await tx.query('INSERT INTO article_photos (article_id, url, position) VALUES ($1, $2, $3)', [
        id,
        url,
        index + 1,
      ]);
    }
    return { ...article, id, createdAt };
  });
}

/** What a price change needs to know about the article. */
export interface ArticlePrice {
  id: string;
  title: string;
  priceCents: number;
  sellerId: string; // owner of the shop of the article
}

/**
 * Reads the current price of an article and locks its row until the end of the transaction:
 * two price changes of the same article run one after the other, never on a stale price.
 */
export async function findArticlePriceForUpdate(
  tx: Transaction,
  articleId: string,
): Promise<ArticlePrice | undefined> {
  const { rows } = await tx.query<ArticlePrice>(
    `SELECT a.id, a.title, a.price_cents AS "priceCents", s.owner_id AS "sellerId"
     FROM articles a JOIN shops s ON s.id = a.shop_id
     WHERE a.id = $1
     FOR UPDATE OF a`,
    [articleId],
  );
  return rows[0];
}

/** Saves the new price and keeps the change in the price history. Returns the date of the change. */
export async function savePriceChange(
  tx: Transaction,
  articleId: string,
  oldPriceCents: number,
  newPriceCents: number,
): Promise<Date> {
  await tx.query('UPDATE articles SET price_cents = $2, updated_at = now() WHERE id = $1', [
    articleId,
    newPriceCents,
  ]);
  const { rows } = await tx.query<{ changedAt: Date }>(
    `INSERT INTO price_history (article_id, old_price_cents, new_price_cents)
     VALUES ($1, $2, $3)
     RETURNING changed_at AS "changedAt"`,
    [articleId, oldPriceCents, newPriceCents],
  );
  return rows[0]!.changedAt;
}
