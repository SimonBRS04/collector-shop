import { describe, expect, it } from 'vitest';
import {
  containsContactDetails,
  controlArticle,
  type ArticleToControl,
} from '../../src/services/article-control.rules.ts';

/** An article that respects every rule; each test breaks one property. */
const valid: ArticleToControl = {
  title: 'Pokémon 151 — Ultra Premium Collection',
  description: 'Sealed box, never opened, bought at release and stored away from light.',
  priceCents: 14990,
  shippingCents: 800,
  photos: ['https://img.example/upc-151.jpg'],
};

const reasonsFor = (changes: Partial<ArticleToControl>) =>
  controlArticle({ ...valid, ...changes }).reasons;

describe('US-A2 — automatic control', () => {
  it('validates an article that respects every rule', () => {
    expect(controlArticle(valid)).toEqual({ status: 'VALIDATED', reasons: [] });
  });

  it('lists every broken rule at once', () => {
    expect(controlArticle({ ...valid, photos: [], priceCents: 0 })).toEqual({
      status: 'REJECTED',
      reasons: ['NO_PHOTO', 'INVALID_PRICE'],
    });
  });
});

describe('US-A2 — rules (boundary values)', () => {
  it.each([
    [0, ['NO_PHOTO']],
    [1, []],
  ])('photos: %i photo(s) gives %j', (count, reasons) => {
    expect(reasonsFor({ photos: Array(count).fill('https://img.example/1.jpg') })).toEqual(reasons);
  });

  it.each([
    [49, ['DESCRIPTION_TOO_SHORT']],
    [50, []],
    [51, []],
  ])('description: %i characters gives %j', (length, reasons) => {
    expect(reasonsFor({ description: 'a'.repeat(length) })).toEqual(reasons);
  });

  it.each([
    [-100, ['INVALID_PRICE']],
    [0, ['INVALID_PRICE']],
    [1, []], // 0.01 €
  ])('price: %i cents gives %j', (priceCents, reasons) => {
    expect(reasonsFor({ priceCents })).toEqual(reasons);
  });

  it.each([
    [-1, ['INVALID_SHIPPING_COST']],
    [0, []], // free shipping
  ])('shipping: %i cents gives %j', (shippingCents, reasons) => {
    expect(reasonsFor({ shippingCents })).toEqual(reasons);
  });

  it('rejects contact details in the title too', () => {
    expect(reasonsFor({ title: 'UPC 151, call 0612345678' })).toEqual(['CONTACT_DETAILS']);
  });
});

describe('US-A2 — contact details detection', () => {
  it.each([
    'write to jean.dupont@mail.fr',
    'JEAN@MAIL.COM',
    'mail: jean@mail.fr, thanks',
    '(jean@mail.fr)',
    'call 0612345678',
    'call 06 12 34 56 78',
    'call 06.12.34.56.78',
    'call 06-12-34-56-78',
    'call +33 6 12 34 56 78',
    'call +33612345678',
  ])('detects "%s"', (text) => {
    expect(containsContactDetails(text)).toBe(true);
  });

  it.each([
    'Edition of 1999, 150 cards',
    'Price 149.90 €, shipping 8 €',
    'Reference 2024-06-12',
    'Size 42, worn twice',
    'Signed @ the 1999 convention',
  ])('does not flag "%s"', (text) => {
    expect(containsContactDetails(text)).toBe(false);
  });
});
