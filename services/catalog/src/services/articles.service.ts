import { HttpError } from '@collector/shared';
import type { Database } from '../database.ts';
import { insertArticle, type Article } from '../repositories/articles.repository.ts';
import { categoryExists } from '../repositories/categories.repository.ts';
import { findShopById } from '../repositories/shops.repository.ts';
import { controlArticle, type ArticleToControl } from './article-control.rules.ts';

export interface SubmittedArticle extends ArticleToControl {
  shopId: string;
  categoryId: string;
}

/**
 * US-A1 and US-A2: a seller submits an article in one of his shops; it is controlled at once
 * and saved as VALIDATED, or REJECTED with the reasons.
 */
export async function submitArticle(
  db: Database,
  sellerId: string,
  submitted: SubmittedArticle,
): Promise<Article> {
  const shop = await findShopById(db, submitted.shopId);
  if (!shop) {
    throw new HttpError(404, 'Shop not found');
  }
  if (shop.ownerId !== sellerId) {
    throw new HttpError(403, 'You can only add articles to your own shops');
  }
  if (!(await categoryExists(db, submitted.categoryId))) {
    throw new HttpError(400, 'Invalid request', [
      { field: 'categoryId', message: 'Category does not exist' },
    ]);
  }

  const { status, reasons } = controlArticle(submitted);
  return insertArticle(db, { ...submitted, status, rejectionReasons: reasons });
}
