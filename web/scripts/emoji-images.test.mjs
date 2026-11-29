import { describe, expect, it } from 'vitest';
import { inUnicodeRange, neededFontSlices, renderEmojiPng, renderOgPng, emojiFileName, emojiSvg } from './emoji-images.mjs';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

describe('emojiFileName', () => {
  it.each([
    ['🐱', '1F431'],
    ['🏳️', '1F3F3'], // VS16(FE0F)は省く
    ['🛠️', '1F6E0'],
    ['👨‍👩‍👧', '1F468-200D-1F469-200D-1F467'] // ZWJを含む場合は省かない
  ])('%s → %s', (emoji, expected) => {
    expect(emojiFileName(emoji)).toBe(expected);
  });

  it('Fluent Emoji FlatのSVGを読める', () => {
    expect(emojiSvg('🐱')).toContain('<svg');
  });
});

describe('inUnicodeRange', () => {
  it('単独の値と範囲の両方を判定する', () => {
    expect(inUnicodeRange('U+25ee8,U+26ff6-26ff8', 0x25ee8)).toBe(true);
    expect(inUnicodeRange('U+25ee8,U+26ff6-26ff8', 0x26ff7)).toBe(true);
    expect(inUnicodeRange('U+25ee8,U+26ff6-26ff8', 0x26ff9)).toBe(false);
  });
});

describe('neededFontSlices', () => {
  const map = { '[0]': 'U+3040-309f', '[1]': 'U+4e00-9fff', latin: 'U+0020-007e' };
  it('文字を含む分割だけを重複なく返す', () => {
    expect(neededFontSlices('あいう漢字ab', map).sort()).toEqual(['[0]', '[1]', 'latin']);
    expect(neededFontSlices('ああ', map)).toEqual(['[0]']);
  });
  it('どの分割にも無い文字は無視する', () => {
    expect(neededFontSlices('😀', map)).toEqual([]);
  });
});

describe('画像の生成', () => {
  it('絵文字から指定サイズの透過PNGを作る', () => {
    const png = renderEmojiPng('🐱', 64);
    expect([...png.subarray(0, 4)]).toEqual(PNG_SIGNATURE);
    expect(png.readUInt32BE(16)).toBe(64); // IHDRの幅
  });

  it('OGP画像は1200x630のPNGになる', async () => {
    const png = await renderOgPng({ emoji: '📈', title: 'テスト記事のタイトル', siteName: 'サイト' });
    expect([...png.subarray(0, 4)]).toEqual(PNG_SIGNATURE);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});
