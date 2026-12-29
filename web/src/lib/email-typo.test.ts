import { describe, expect, it } from 'vitest';
import { acceptedDomains, suggestedDomains, suggestEmail } from './email-typo';

describe('suggestEmail', () => {
  it.each([
    ['gmai.com', 'gmail.com'], // 抜け
    ['gmaill.com', 'gmail.com'], // 余分
    ['gmail.con', 'gmail.com'], // 置き換え
    ['gmial.com', 'gmail.com'], // 入れ替え
    ['GMAIL.CO', 'gmail.com'],
    ['gmailcom', 'gmail.com'],
    ['yahoo.co.pj', 'yahoo.co.jp'],
    ['docomo.ne.j', 'docomo.ne.jp'],
    ['gmail.co.jp', 'gmail.com'], // 対応表
    ['yahoo.ne.jp', 'yahoo.co.jp']
  ])('%s には %s を提案する', (typed, expected) => {
    expect(suggestEmail(`User.Name@${typed}`)).toBe(`User.Name@${expected}`);
  });

  it('リストにあるドメインは指摘しない', () => {
    for (const domain of [...suggestedDomains, ...acceptedDomains]) expect(suggestEmail(`user@${domain}`)).toBe('');
  });

  it.each(['user@example.com', 'user@we.com', 'user@gmeil.co', 'user@', 'user', ''])('%s には何も提案しない', (email) => {
    expect(suggestEmail(email)).toBe('');
  });
});
