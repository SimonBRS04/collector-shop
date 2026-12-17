import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HttpError, validate } from '../src/index.ts';

const schema = z.object({ name: z.string().trim().min(3), price: z.number().int() });

describe('validate', () => {
  it('returns the cleaned data when it is valid', () => {
    expect(validate(schema, { name: '  Vintage  ', price: 1500 })).toEqual({
      name: 'Vintage',
      price: 1500,
    });
  });

  it('throws a 400 listing every invalid field', () => {
    try {
      validate(schema, { name: 'ab', price: 'free' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
      expect((error as HttpError).details).toEqual([
        expect.objectContaining({ field: 'name' }),
        expect.objectContaining({ field: 'price' }),
      ]);
    }
  });

  it('rejects a missing body', () => {
    expect(() => validate(schema, undefined)).toThrow(HttpError);
  });
});
