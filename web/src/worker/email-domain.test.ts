// @vitest-environment node

import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkMailDomain, type MailResolver } from './email-domain';

const fail = (code: string) => async () => { throw Object.assign(new Error(code), { code }); };
const resolver = (overrides: Partial<MailResolver>): MailResolver => ({
  resolveMx: fail('ENODATA'),
  resolve4: fail('ENODATA'),
  resolve6: fail('ENODATA'),
  ...overrides
});

afterEach(() => vi.useRealTimers());

describe('checkMailDomain', () => {
  it.each<[string, Partial<MailResolver>, boolean | null]>([
    ['an MX record', { resolveMx: async () => [{ exchange: 'mx.example.com' }] }, true],
    ['a null MX record', { resolveMx: async () => [{ exchange: '' }] }, false],
    ['a missing domain', { resolveMx: fail('ENOTFOUND') }, false],
    ['only an address record', { resolve6: async () => ['2001:db8::1'] }, true],
    ['no records at all', {}, false],
    ['a failing MX lookup', { resolveMx: fail('ESERVFAIL') }, null],
    ['a failing address lookup', { resolve4: fail('ETIMEOUT') }, null]
  ])('judges %s', async (_label, records, expected) => {
    await expect(checkMailDomain('example.com', resolver(records))).resolves.toBe(expected);
  });

  it('gives up after two seconds', async () => {
    vi.useFakeTimers();
    const result = checkMailDomain('example.com', resolver({ resolveMx: () => new Promise(() => {}) }));
    await vi.advanceTimersByTimeAsync(2000);
    await expect(result).resolves.toBeNull();
  });
});
