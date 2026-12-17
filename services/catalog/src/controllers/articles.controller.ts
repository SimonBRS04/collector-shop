import { currentUser, validate } from '@collector/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { Database } from '../database.ts';
import { submitArticle } from '../services/articles.service.ts';

// Upper bound of the amounts (1,000,000 €): keeps them far from the database integer limit.
const MAX_CENTS = 100_000_000;
const amountInCents = z.number().int().min(-MAX_CENTS).max(MAX_CENTS);

/**
 * Body of POST /articles. This only checks the FORMAT (400 if wrong). Business rules, such as a
 * price above 0 or a long enough description, are applied by the automatic control afterwards:
 * an article that breaks them is saved as REJECTED, with its reasons.
 */
export const submitArticleSchema = z.object({
  shopId: z.uuid(),
  categoryId: z.uuid(),
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().max(5000),
  priceCents: amountInCents,
  shippingCents: amountInCents,
  // Links only, never downloaded by the service: HTTPS only, bounded length, 10 at most.
  photos: z.array(z.url({ protocol: /^https$/ }).max(2048)).max(10),
});

export function articlesController(db: Database) {
  /** POST /articles: the seller is the connected user. */
  const submit: RequestHandler = async (req, res) => {
    const submitted = validate(submitArticleSchema, req.body);
    const article = await submitArticle(db, currentUser(res).id, submitted);
    res.status(201).json(article);
  };

  return { submit };
}
