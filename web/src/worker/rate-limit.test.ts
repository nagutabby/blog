// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { allowContactSubmission, allowDomainCheck, clientNetwork, DynamoRateLimitStore, MemoryRateLimitStore } from './rate-limit';

const secret = 'test-secret';
const now = new Date('2026-01-01T00:30:00Z');

describe('contact rate limit', () => {
  const submit = (store: MemoryRateLimitStore, clientIP: string, at = now) =>
    allowContactSubmission(store, { clientIP, secret, now: at });

  it('allows three submissions per client in an hour', async () => {
    const store = new MemoryRateLimitStore();
    for (let index = 0; index < 3; index += 1) await expect(submit(store, '192.0.2.1')).resolves.toBe(true);
    await expect(submit(store, '192.0.2.1')).resolves.toBe(false);
    await expect(submit(store, '192.0.2.1', new Date('2026-01-01T01:00:00Z'))).resolves.toBe(true);
  });

  it('caps all clients at twenty a day without counting rejected ones', async () => {
    const store = new MemoryRateLimitStore();
    for (let index = 0; index < 10; index += 1) await submit(store, '192.0.2.1');
    for (let index = 0; index < 17; index += 1) await expect(submit(store, `198.51.100.${index}`)).resolves.toBe(true);
    await expect(submit(store, '203.0.113.1')).resolves.toBe(false);
    await expect(submit(store, '203.0.113.1', new Date('2026-01-02T00:00:00Z'))).resolves.toBe(true);
  });

  it('allows thirty domain checks in ten minutes without using the submission quota', async () => {
    const store = new MemoryRateLimitStore();
    const check = (at = now) => allowDomainCheck(store, { clientIP: '192.0.2.1', secret, now: at });
    for (let index = 0; index < 30; index += 1) await expect(check()).resolves.toBe(true);
    await expect(check()).resolves.toBe(false);
    await expect(submit(store, '192.0.2.1')).resolves.toBe(true);
    await expect(check(new Date('2026-01-01T00:40:00Z'))).resolves.toBe(true);
  });

  it('does not store the raw address', async () => {
    const hit = vi.fn(async (_key: string, _limit: number, _expiresAt: number) => true);
    await allowContactSubmission({ hit }, { clientIP: '192.0.2.1', secret, now });
    expect(hit.mock.calls.map(([key]) => key).join()).not.toContain('192.0.2.1');
    expect(hit.mock.calls[0]?.[2]).toBe(Date.parse('2026-01-01T01:00:00Z') / 1000);
  });

  it.each([
    ['192.0.2.1', '192.0.2.1'],
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2'],
    ['2001:0db8:0001:0002::9', '2001:db8:1:2'],
    ['2001:db8::1', '2001:db8:0:0']
  ])('groups %s as %s', (ip, expected) => {
    expect(clientNetwork(ip)).toBe(expected);
  });

  it('treats a failed condition as over the limit and rethrows other errors', async () => {
    const send = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('limit'), { name: 'ConditionalCheckFailedException' }))
      .mockRejectedValueOnce(new Error('unavailable'));
    const store = new DynamoRateLimitStore('rate-limits', { send } as unknown as DynamoDBDocumentClient);

    await expect(store.hit('global#0', 1, 1)).resolves.toBe(false);
    await expect(store.hit('global#0', 1, 1)).rejects.toThrow('unavailable');
  });
});
