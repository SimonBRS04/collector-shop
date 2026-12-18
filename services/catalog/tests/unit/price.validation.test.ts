import { describe, expect, it } from 'vitest';
import { articleIdSchema, changePriceSchema } from '../../src/controllers/articles.controller.ts';

const isValidPrice = (priceCents: unknown) => changePriceSchema.safeParse({ priceCents }).success;

describe('US-B2 — new price format (400 when invalid)', () => {
  it.each([
    ['0', 0, false],
    ['0.01 €', 1, true],
    ['1,000,000 €', 100_000_000, true],
    ['above 1,000,000 €', 100_000_001, false],
    ['a fraction of cent', 12.5, false],
    ['a text', '120', false],
  ])('price of %s: valid = %s', (_label, priceCents, valid) => {
    expect(isValidPrice(priceCents)).toBe(valid);
  });

  it('requires a UUID as article identifier', () => {
    expect(articleIdSchema.safeParse({ id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' }).success).toBe(
      true,
    );
    expect(articleIdSchema.safeParse({ id: '42' }).success).toBe(false);
  });
});
