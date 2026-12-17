import { describe, expect, it } from 'vitest';
import { submitArticleSchema } from '../../src/controllers/articles.controller.ts';

const valid = {
  shopId: '0b6c6a43-1d4a-4c63-9f3f-7f1a2b3c4d5e',
  categoryId: '7d2f9a10-5b6c-4d7e-8f90-a1b2c3d4e5f6',
  title: 'Pokémon 151 — UPC',
  description: 'Sealed.',
  priceCents: 14990,
  shippingCents: 800,
  photos: ['https://img.example/upc-151.jpg'],
};

const isValid = (changes: Record<string, unknown>) =>
  submitArticleSchema.safeParse({ ...valid, ...changes }).success;

describe('US-A1 — article format (400 when invalid)', () => {
  it('accepts a well-formed article', () => {
    expect(isValid({})).toBe(true);
  });

  it.each([
    ['2 characters', 'ab', false],
    ['3 characters', 'abc', true],
    ['100 characters', 'a'.repeat(100), true],
    ['101 characters', 'a'.repeat(101), false],
  ])('title of %s: valid = %s', (_label, title, valid) => {
    expect(isValid({ title })).toBe(valid);
  });

  it('accepts zero photos (rejected later by the control, not by the format)', () => {
    expect(isValid({ photos: [] })).toBe(true);
  });

  it.each([
    ['10 photos', 10, true],
    ['11 photos', 11, false],
  ])('%s: valid = %s', (_label, count, valid) => {
    expect(isValid({ photos: Array(count).fill('https://img.example/1.jpg') })).toBe(valid);
  });

  it.each(['http://img.example/1.jpg', 'javascript:alert(1)', 'not a link'])(
    'refuses the photo link "%s"',
    (url) => {
      expect(isValid({ photos: [url] })).toBe(false);
    },
  );

  it('accepts a price of 0 (rejected later by the control) but not a decimal amount', () => {
    expect(isValid({ priceCents: 0 })).toBe(true);
    expect(isValid({ priceCents: 14.9 })).toBe(false);
  });

  it('refuses amounts beyond 1,000,000 €', () => {
    expect(isValid({ priceCents: 100_000_001 })).toBe(false);
  });

  it('refuses identifiers that are not UUIDs', () => {
    expect(isValid({ shopId: '42' })).toBe(false);
  });
});
