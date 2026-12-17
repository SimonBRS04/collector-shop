import type { z } from 'zod';
import { HttpError } from './errors.ts';

/** One invalid field, as returned to the client. */
export interface FieldError {
  field: string;
  message: string;
}

/**
 * Checks data received from a client against a schema. Returns the cleaned data (e.g. trimmed),
 * or throws a 400 listing every invalid field, so the client can correct them all at once.
 */
export function validate<Schema extends z.ZodType>(schema: Schema, data: unknown): z.infer<Schema> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details: FieldError[] = result.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(400, 'Invalid request', details);
  }
  return result.data;
}
