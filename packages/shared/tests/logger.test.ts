import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/index.ts';

/** Collects every line written by the logger so the test can read it. */
function captureOutput(): { stream: Writable; lines: () => Record<string, unknown>[] } {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(String(chunk));
      callback();
    },
  });
  return { stream, lines: () => chunks.map((line) => JSON.parse(line)) };
}

describe('createLogger', () => {
  it('writes JSON lines tagged with the service name', () => {
    const output = captureOutput();
    const logger = createLogger('catalog', 'info', output.stream);

    logger.info('service started');

    expect(output.lines()[0]).toMatchObject({ name: 'catalog', msg: 'service started' });
  });

  it('never writes the access token of a request', () => {
    const output = captureOutput();
    const logger = createLogger('catalog', 'info', output.stream);

    logger.info({ req: { headers: { authorization: 'Bearer secret-token' } } }, 'request received');

    expect(JSON.stringify(output.lines())).not.toContain('secret-token');
  });

  it('uses the info level by default', () => {
    const logger = createLogger('catalog');

    expect(logger.level).toBe('info');
  });

  it('ignores messages below the configured level', () => {
    const output = captureOutput();
    const logger = createLogger('catalog', 'warn', output.stream);

    logger.info('not written');
    logger.warn('written');

    expect(output.lines()).toHaveLength(1);
  });
});
