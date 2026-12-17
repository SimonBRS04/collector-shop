import { describe, expect, it } from 'vitest';
import { createShopSchema } from '../../src/controllers/shops.controller.ts';

// US-A0: the shop name must be 3 to 50 characters long, spaces around it ignored.
describe('US-A0 — shop name validation (boundary values)', () => {
  it.each([
    ['2 characters', 'ab', false],
    ['3 characters', 'abc', true],
    ['50 characters', 'a'.repeat(50), true],
    ['51 characters', 'a'.repeat(51), false],
    ['only spaces', '     ', false],
  ])('%s: valid = %s', (_label, name, valid) => {
    expect(createShopSchema.safeParse({ name }).success).toBe(valid);
  });

  it('removes the spaces around the name', () => {
    expect(createShopSchema.parse({ name: '  Pokémon corner  ' }).name).toBe('Pokémon corner');
  });
});
