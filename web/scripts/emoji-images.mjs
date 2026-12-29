// Unicodeの絵文字から画像(favicon・OGP)を作るためのライブラリ。OSの絵文字フォントには依存しない。
//   - 絵文字の絵: Fluent Emoji Flat(Microsoft、MIT)のSVG(emoji-svg.mjs)
//   - 文字(タイトル): @fontsource/noto-sans-jp のWOFF2を、必要な文字を含む分割だけ読み込む
//   - 描画: satori(JSX風ツリー→SVG) + @resvg/resvg-js(SVG→PNG)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { emojiSvg } from './emoji-svg.mjs';

export { emojiSvg };

const require = createRequire(import.meta.url);

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const TEXT_WIDTH = OG_WIDTH - 80 * 2 - 280 - 64;
const COLORS = { background: '#282a36', text: '#f8f8f2', muted: '#bd93f9' };

/** 絵文字(Unicode文字)を絵文字の配信ファイル名(拡張子なし)にする。例: 🐱 → 1F431、🏳️ → 1F3F3(src/lib/emoji.tsと同じ規則) */
/** @param {string} emoji */
export function emojiFileName(emoji) {
  const codePoints = [...emoji].map((char) => (char.codePointAt(0) ?? 0).toString(16).toUpperCase());
  // 絵文字表示を指定するVS16(FE0F)は、ZWJ連結(200D)・キーキャップ(20E3)以外ではファイル名に含まれない
  const keep = codePoints.includes('200D') || codePoints.includes('20E3');
  return (keep ? codePoints : codePoints.filter((cp) => cp !== 'FE0F')).join('-');
}

/** @param {string} range @param {number} codePoint */
export function inUnicodeRange(range, codePoint) {
  return range.split(',').some((part) => {
    const [from = 0, to = from] = part.replace(/^U\+/i, '').split('-').map((hex) => Number.parseInt(hex, 16));
    return codePoint >= from && codePoint <= to;
  });
}

/**
 * fontsourceのCSSの@font-faceから、{ フォントファイル名: unicode-range } を作る。
 * 範囲が重なる文字はCSSと同じく後の定義を優先するので、後の定義から順に並べる。
 */
/** @param {string} css @returns {Record<string, string>} */
export function parseFontFaces(css) {
  const faces = [...css.matchAll(/@font-face\s*\{[^}]*?url\(\.\/files\/([^)]+)\)[^}]*?unicode-range:\s*([^;}]+)/g)];
  return Object.fromEntries(faces.reverse().map(([, file = '', range = '']) => [file, range.replace(/\s+/g, '')]));
}

/** 文字列を描画するのに必要なNoto Sans JPの分割名(unicodeMapのキー)を返す */
/** @param {string} text @param {Record<string, string>} unicodeMap */
export function neededFontSlices(text, unicodeMap) {
  const slices = new Set();
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    const found = Object.entries(unicodeMap).find(([, range]) => inUnicodeRange(range, codePoint));
    if (found) slices.add(found[0]);
  }
  return [...slices];
}

const fontDirectory = () => join(require.resolve('@fontsource/noto-sans-jp/package.json'), '..');

export const loadUnicodeMap = () => parseFontFaces(readFileSync(join(fontDirectory(), '700.css'), 'utf8'));

/** @param {string} slice */
const fontName = (slice) => `Noto Sans JP ${slice}`;

/** @param {string} text @returns {Parameters<typeof satori>[1]['fonts']} */
function loadFonts(text) {
  return neededFontSlices(text, loadUnicodeMap()).map((slice) => ({
    // 分割ごとに別名を付け、fontFamilyのフォールバック一覧で順に探させる(同名だと最初の1つしか使われない)
    name: fontName(slice),
    weight: /** @type {const} */ (700),
    style: /** @type {const} */ ('normal'),
    data: readFileSync(join(fontDirectory(), 'files', slice))
  }));
}

/** @param {string} svg */
const svgDataUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
/** @param {string} type @param {Record<string, unknown>} style @param {unknown} children */
const node = (type, style, children) => ({ type, props: { style: { display: 'flex', ...style }, children } });

/** 絵文字だけのPNG(favicon・アイコン用)。背景は透過 */
/** @param {string} emoji @param {number} size */
export function renderEmojiPng(emoji, size) {
  const resvg = new Resvg(emojiSvg(emoji), { fitTo: { mode: 'width', value: size } });
  return resvg.render().asPng();
}

/** 絵文字とタイトルのOGP画像(1200x630)のPNG */
/** @param {{ emoji: string, title: string, siteName: string }} options */
export async function renderOgPng({ emoji, title, siteName }) {
  const fonts = loadFonts(`${title}${siteName}`);
  const tree = node(
    'div',
    {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      background: COLORS.background,
      color: COLORS.text,
      alignItems: 'center',
      padding: '0 80px',
      gap: 64,
      fontFamily: fonts.map((font) => `"${font.name}"`).join(', ')
    },
    [
      { type: 'img', props: { src: svgDataUri(emojiSvg(emoji)), width: 280, height: 280 } },
      // 横幅は 画像幅 - 左右の余白 - 絵文字 - 間隔。日本語は単語の区切りが無いので、文字単位で折り返す
      node('div', { flexDirection: 'column', width: TEXT_WIDTH, gap: 32 }, [
        node('div', { fontSize: title.length > 24 ? 52 : 64, fontWeight: 700, lineHeight: 1.35, wordBreak: 'break-all' }, title),
        node('div', { fontSize: 32, fontWeight: 700, color: COLORS.muted }, siteName)
      ])
    ]
  );
  const svg = await satori(tree, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts
  });
  return new Resvg(svg).render().asPng();
}
