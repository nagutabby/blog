import { describe, expect, it } from 'vitest';
import { inUnicodeRange, loadUnicodeMap, neededFontSlices, parseFontFaces, renderEmojiPng, renderOgPng, emojiFileName, emojiSvg } from './emoji-images.mjs';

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

describe('parseFontFaces', () => {
  it('フォントファイル名とunicode-rangeの対応を、後の定義から順に返す', () => {
    const css = `
      @font-face { font-family: 'A'; src: url(./files/a.woff2) format(woff2); unicode-range: U+0020-007E, U+00A0; }
      @font-face { font-family: 'A'; src: url(./files/b.woff2) format(woff2); unicode-range: U+3040-309F; }
    `;
    expect(Object.entries(parseFontFaces(css))).toEqual([
      ['b.woff2', 'U+3040-309F'],
      ['a.woff2', 'U+0020-007E,U+00A0']
    ]);
  });

  // fontsourceの構成が変わると、OGP画像の文字が無言で欠ける
  it('インストール済みのNoto Sans JPから、日本語・英数字・記号の分割を引ける', () => {
    const map = loadUnicodeMap();
    for (const char of 'あア漢字Aa1!?「」()・ー、。') {
      expect(neededFontSlices(char, map), char).toHaveLength(1);
    }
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
