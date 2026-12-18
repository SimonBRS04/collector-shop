// Contract of the events exchanged between the services through RabbitMQ.
// The publisher and the consumers import it from here, so they always agree on its shape.

/** Routing key of the event published by catalog when a seller changes a price. */
export const PRICE_CHANGED = 'catalog.price.changed';

export interface PriceChangedEvent {
  eventId: string; // unique: lets the consumers ignore an event delivered twice
  type: 'PriceChanged';
  occurredAt: string; // ISO 8601 date
  articleId: string;
  title: string;
  sellerId: string;
  oldPriceCents: number;
  newPriceCents: number;
}
