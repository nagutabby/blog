// 絵文字(Unicode文字)は、OSの絵文字フォントではなく、Fluent Emoji(Microsoft、MIT)のFlat版SVGで表示する
// (端末による見た目の差をなくす)。SVGへの変換は scripts/emoji-svg.mjs。
// SVGは /emoji/<名前>.svg としてビルド時に配信する(src/pages/emoji/[name].svg.ts)。

/** ページ見出しなどコードで直接使う絵文字 */
export const fixedEmojis = ['🐱', '📖', '📦', '📨'] as const;

/** 絵文字を配信用のファイル名のファイル名(拡張子なし)にする。例: 🐱 → 1F431、🏳️ → 1F3F3 */
export function emojiFileName(emoji: string): string {
  const codePoints = [...emoji].map((char) => (char.codePointAt(0) ?? 0).toString(16).toUpperCase());
  // 絵文字表示を指定するVS16(FE0F)は、ZWJ連結(200D)・キーキャップ(20E3)以外ではファイル名に含まれない
  const keepVariationSelector = codePoints.includes('200D') || codePoints.includes('20E3');
  return (keepVariationSelector ? codePoints : codePoints.filter((cp) => cp !== 'FE0F')).join('-');
}

export const emojiUrl = (emoji: string): string => `/emoji/${emojiFileName(emoji)}.svg`;
