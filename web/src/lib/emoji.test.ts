import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { emojiFileName as scriptEmojiFileName } from '../../scripts/emoji-images.mjs';
import { emojiFileName, emojiUrl, fixedEmojis } from './emoji';

describe('emojiFileName', () => {
  it.each([
    ['🐱', '1F431'],
    ['🏳️', '1F3F3'], // VS16(FE0F)は省く
    ['🛠️', '1F6E0'],
    ['👨‍👩‍👧', '1F468-200D-1F469-200D-1F467'], // ZWJを含む場合は省かない
    ['#️⃣', '23-FE0F-20E3'] // キーキャップも省かない
  ])('%s → %s', (emoji, expected) => {
    expect(emojiFileName(emoji)).toBe(expected);
  });

  it('画像生成スクリプトと同じファイル名になる', () => {
    for (const emoji of ['🐱', '🏳️', '⛓️', '👨‍👩‍👧', '#️⃣']) expect(emojiFileName(emoji)).toBe(scriptEmojiFileName(emoji));
  });

  it('配信パスにする', () => {
    expect(emojiUrl('🐱')).toBe('/emoji/1F431.svg');
  });
});

describe('fixedEmojis', () => {
  // SVGは一覧にある絵文字だけが生成されるので、漏れるとページで画像が表示されない
  it('ページに直接書いた絵文字をすべて含む', () => {
    const pages = resolve(process.cwd(), 'src/pages');
    const used = readdirSync(pages, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.astro'))
      .flatMap((file) => [...readFileSync(join(pages, file), 'utf8').matchAll(/const emoji = '([^']+)'/g)].map((match) => match[1]!));

    expect(used).toContain('📨');
    expect(fixedEmojis).toEqual(expect.arrayContaining(used));
  });
});
