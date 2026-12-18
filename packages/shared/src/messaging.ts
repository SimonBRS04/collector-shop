import amqp, { type ChannelModel } from 'amqplib';
import type { Logger } from './logger.ts';

/**
 * The single exchange of the platform. A service publishes an event with a routing key
 * (e.g. "catalog.price.changed"); every queue bound to that key receives its own copy.
 */
export const EVENTS_EXCHANGE = 'collector.events';

/** A connection to RabbitMQ. */
export type BrokerConnection = ChannelModel;

/** Publishes an event; resolves only once the broker has stored it. */
export type Publish = (routingKey: string, event: { eventId: string }) => Promise<void>;

export function connectBroker(url: string): Promise<BrokerConnection> {
  return amqp.connect(url);
}

/**
 * Creates the publishing function of a service. It uses a "confirm channel": the broker answers
 * each message once it has stored it (publisher confirms), so a resolved publish is never lost.
 */
export async function createPublisher(
  connection: BrokerConnection,
  logger: Logger,
): Promise<Publish> {
  const channel = await connection.createConfirmChannel();
  await channel.assertExchange(EVENTS_EXCHANGE, 'topic', { durable: true });

  return (routingKey, event) =>
    new Promise((resolve, reject) => {
      const content = Buffer.from(JSON.stringify(event));
      const options = {
        persistent: true, // written to disk: survives a broker restart
        contentType: 'application/json',
        messageId: event.eventId,
      };
      const fail = (error: unknown) => {
        logger.error({ err: error, routingKey, eventId: event.eventId }, 'event not published');
        reject(new Error('Event not confirmed by the broker'));
      };
      try {
        channel.publish(EVENTS_EXCHANGE, routingKey, content, options, (error) =>
          error ? fail(error) : resolve(),
        );
      } catch (error) {
        fail(error); // the channel is already closed: the broker connection was lost
      }
    });
}
