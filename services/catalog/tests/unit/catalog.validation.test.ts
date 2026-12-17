import { describe, expect, it } from 'vitest';
import { catalogQuerySchema } from '../../src/controllers/catalog.controller.ts';

describe('US-A3 — catalog query (pagination boundaries)', () => {
  it('uses page 1 and 20 articles by default', () => {
    expect(catalogQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('reads the numbers from the query string', () => {
    expect(catalogQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    ['page 0', { page: '0' }],
    ['page size 0', { pageSize: '0' }],
    ['page size 51', { pageSize: '51' }],
    ['a page that is not a number', { page: 'two' }],
    ['a category that is not a UUID', { categoryId: 'cards' }],
  ])('refuses %s', (_label, query) => {
    expect(catalogQuerySchema.safeParse(query).success).toBe(false);
  });
});
