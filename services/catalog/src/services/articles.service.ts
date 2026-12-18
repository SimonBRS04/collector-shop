import { randomUUID } from 'node:crypto';
import { HttpError, PRICE_CHANGED, type PriceChangedEvent, type Publish } from '@collector/shared';
import { withTransaction, type Database } from '../database.ts';
import {
  findArticlePriceForUpdate,
  insertArticle,
  savePriceChange,
  type Article,
} from '../repositories/articles.repository.ts';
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

/**
 * US-B2: the owner of an article changes its price. The new price, its history line and the
 * PriceChanged event are saved together: the transaction is committed only once RabbitMQ has
 * confirmed the event. If the broker does not answer, nothing changes and the seller gets 503.
 * The same price again changes nothing (no history line, no event).
 */
export async function changePrice(
  db: Database,
  publish: Publish,
  sellerId: string,
  articleId: string,
  newPriceCents: number,
): Promise<{ id: string; priceCents: number }> {
  return withTransaction(db, async (tx) => {
    const article = await findArticlePriceForUpdate(tx, articleId);
    if (!article) {
      throw new HttpError(404, 'Article not found');
    }
    if (article.sellerId !== sellerId) {
      throw new HttpError(403, 'You can only change the price of your own articles');
    }

    if (newPriceCents !== article.priceCents) {
      const changedAt = await savePriceChange(tx, articleId, article.priceCents, newPriceCents);
      const event: PriceChangedEvent = {
        eventId: randomUUID(),
        type: 'PriceChanged',
        occurredAt: changedAt.toISOString(),
        articleId,
        title: article.title,
        sellerId,
        oldPriceCents: article.priceCents,
        newPriceCents,
      };
      try {
        await publish(PRICE_CHANGED, event);
      } catch {
        // The error is logged by the publisher; the transaction is cancelled.
        throw new HttpError(503, 'Price change unavailable, please try again later');
      }
    }
    return { id: articleId, priceCents: newPriceCents };
  });
}
