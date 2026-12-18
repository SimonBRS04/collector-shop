// Integration test on a real RabbitMQ (the one of npm run dev:up, or the pipeline's).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  connectBroker,
  createPublisher,
  EVENTS_EXCHANGE,
  type BrokerConnection,
  type Logger,
} from '../src/index.ts';
import { testBrokerUrl } from '../src/testing.ts';

let connection: BrokerConnection;
const logger = { error: vi.fn() } as unknown as Logger;

beforeAll(async () => {
  connection = await connectBroker(testBrokerUrl());
});

afterAll(async () => {
  await connection?.close();
});

describe('publisher', () => {
  it('resolves once the broker has stored the event, which reaches the bound queues', async () => {
    const publish = await createPublisher(connection, logger);
    // A temporary queue, bound to a key used by this test only.
    const routingKey = `test.${randomUUID()}`;
    const channel = await connection.createChannel();
    const { queue } = await channel.assertQueue('', { exclusive: true });
    await channel.bindQueue(queue, EVENTS_EXCHANGE, routingKey);

    await publish(routingKey, { eventId: 'evt-1' });

    const message = await channel.get(queue, { noAck: true });
    expect(message).not.toBe(false);
    if (!message) return;
    expect(JSON.parse(message.content.toString())).toEqual({ eventId: 'evt-1' });
    expect(message.properties).toMatchObject({
      messageId: 'evt-1',
      contentType: 'application/json',
      deliveryMode: 2, // persistent
    });
    await channel.close();
  });

  it('rejects when the broker refuses the message (negative confirm)', async () => {
    // A fake broker that answers every message with an error, as RabbitMQ does when it cannot store it.
    const refusingConnection = {
      createConfirmChannel: async () => ({
        assertExchange: async () => ({}),
        publish: (...args: unknown[]) => (args.at(-1) as (error: Error) => void)(new Error('nack')),
      }),
    } as unknown as BrokerConnection;
    const publish = await createPublisher(refusingConnection, logger);

    await expect(publish('test.refused', { eventId: 'evt-3' })).rejects.toThrow(
      'Event not confirmed by the broker',
    );
  });

  it('rejects and logs the error when the connection to the broker is lost', async () => {
    const lostConnection = await connectBroker(testBrokerUrl());
    const publish = await createPublisher(lostConnection, logger);
    await lostConnection.close();

    await expect(publish('test.lost', { eventId: 'evt-2' })).rejects.toThrow(
      'Event not confirmed by the broker',
    );
    expect(logger.error).toHaveBeenCalled();
  });
});
