// Automatic control of the submitted articles (US-A2): an article is published only if it
// respects every rule below. To change a threshold, edit its constant; to add a rule, add one
// line to CONTROL_RULES and its test in tests/unit/article-control.rules.test.ts.

export const MIN_DESCRIPTION_LENGTH = 50;

/** What the control looks at. Amounts are in cents. */
export interface ArticleToControl {
  title: string;
  description: string;
  priceCents: number;
  shippingCents: number;
  photos: string[];
}

export type RejectionReason =
  | 'NO_PHOTO'
  | 'DESCRIPTION_TOO_SHORT'
  | 'INVALID_PRICE'
  | 'INVALID_SHIPPING_COST'
  | 'CONTACT_DETAILS';

interface ControlRule {
  reason: RejectionReason;
  isRespected: (article: ArticleToControl) => boolean;
}

// Direct exchanges between buyers and sellers are forbidden: no e-mail, no phone number.
// Patterns are kept simple so that a crafted text cannot make them slow (ReDoS): the e-mail
// pattern is checked word by word, from the start to the end of each word.
const WORD_SEPARATORS = /[\s,;:()<>"']+/;
const EMAIL = /^[\w.+-]+@[\w-]+\.[\w.-]+$/;
// French numbers, digit pairs with an optional separator:
// 0612345678, 06 12 34 56 78, 06.12.34.56.78, 06-12-34-56-78, +33 6 12 34 56 78.
const FRENCH_PHONE = /(?:\+33\s?|\b0)[1-9][\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}\b/;

export function containsContactDetails(text: string): boolean {
  const hasEmail = text.split(WORD_SEPARATORS).some((word) => EMAIL.test(word));
  return hasEmail || FRENCH_PHONE.test(text);
}

export const CONTROL_RULES: ControlRule[] = [
  { reason: 'NO_PHOTO', isRespected: (a) => a.photos.length >= 1 },
  {
    reason: 'DESCRIPTION_TOO_SHORT',
    isRespected: (a) => a.description.length >= MIN_DESCRIPTION_LENGTH,
  },
  { reason: 'INVALID_PRICE', isRespected: (a) => a.priceCents > 0 },
  { reason: 'INVALID_SHIPPING_COST', isRespected: (a) => a.shippingCents >= 0 },
  {
    reason: 'CONTACT_DETAILS',
    isRespected: (a) => !containsContactDetails(`${a.title} ${a.description}`),
  },
];

export interface ControlResult {
  status: 'VALIDATED' | 'REJECTED';
  reasons: RejectionReason[];
}

/** Applies every rule and lists all the broken ones, so the seller can fix them at once. */
export function controlArticle(article: ArticleToControl): ControlResult {
  const reasons = CONTROL_RULES.filter((rule) => !rule.isRespected(article)).map(
    (rule) => rule.reason,
  );
  return { status: reasons.length === 0 ? 'VALIDATED' : 'REJECTED', reasons };
}
