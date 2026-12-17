import { currentUser, validate } from '@collector/shared';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { Database } from '../database.ts';
import type { Shop } from '../repositories/shops.repository.ts';
import { createShop, listShopsOfSeller } from '../services/shops.service.ts';

/** Body of POST /shops. The name is trimmed, then must be 3 to 50 characters long. */
export const createShopSchema = z.object({
  name: z.string().trim().min(3).max(50),
});

/**
 * What the client receives. Every seller is a private seller on Collector: the front-end shows
 * the code "PRIVATE" as "Vendeur particulier" or "Private seller", depending on the language.
 */
function toResponse(shop: Shop) {
  return { id: shop.id, name: shop.name, sellerStatus: 'PRIVATE', createdAt: shop.createdAt };
}

export function shopsController(db: Database) {
  /** POST /shops: the owner is the connected user, never a value sent in the body. */
  const create: RequestHandler = async (req, res) => {
    const { name } = validate(createShopSchema, req.body);
    const shop = await createShop(db, currentUser(res).id, name);
    res.status(201).json(toResponse(shop));
  };

  /** GET /shops/mine: the shops of the connected seller. */
  const listMine: RequestHandler = async (_req, res) => {
    const shops = await listShopsOfSeller(db, currentUser(res).id);
    res.json({ items: shops.map(toResponse) });
  };

  return { create, listMine };
}
