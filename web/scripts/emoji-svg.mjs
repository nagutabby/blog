// 絵文字(Unicode文字)を、Fluent Emoji(Microsoft、MIT)のFlat版SVGにする。OSの絵文字フォントには依存しない。
//   - 絵文字 → 名前: unicode-emoji-json(CLDRの名前。例: 🔍 → magnifying_glass_tilted_left)
//   - 名前 → SVG: @iconify-json/fluent-emoji-flat(名前はkebab-case。例: magnifying-glass-tilted-left)
import icons from '@iconify-json/fluent-emoji-flat/icons.json' with { type: 'json' };
import byEmoji from 'unicode-emoji-json/data-by-emoji.json' with { type: 'json' };

const VS16 = '️';

/**
 * 絵文字に対応するFluent Emoji Flatのアイコン名。無ければundefined
 * @param {string} emoji
 * @returns {string | undefined}
 */
export function fluentIconName(emoji) {
  /** @type {Record<string, { slug: string }>} */
  const table = byEmoji;
  const entry = table[emoji] ?? table[emoji.replaceAll(VS16, '')] ?? table[`${emoji}${VS16}`];
  const name = entry?.slug.replaceAll('_', '-');
  return name && name in icons.icons ? name : undefined;
}

/** Fluent Emoji Flatで表示できる絵文字か */
export const hasFluentEmoji = (/** @type {string} */ emoji) => fluentIconName(emoji) !== undefined;

/**
 * 絵文字のFlat版SVG
 * @param {string} emoji
 */
export function emojiSvg(emoji) {
  const name = fluentIconName(emoji);
  if (!name) throw new Error(`Fluent Emoji Flatに「${emoji}」がありません`);
  /** @type {Record<string, { body: string, width?: number, height?: number }>} */
  const all = icons.icons;
  const icon = all[name];
  if (!icon) throw new Error(`Fluent Emoji Flatに「${name}」がありません`);
  const { width = icons.width ?? 32, height = icons.height ?? 32 } = icon;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${icon.body}</svg>`;
}
