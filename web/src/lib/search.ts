import type { SearchEntry, SearchEntryType } from '$lib/types/search';

export const typeLabels: Record<SearchEntryType, string> = {
  article: '記事',
  review: 'レビュー',
  slide: 'スライド'
};

// 全角・半角、大文字・小文字の違いを無視して比較する
const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

/**
 * タイトルと本文から検索する。空白区切りの語は、すべて(AND)含むものだけが対象。
 * タイトルに含まれる語が多いものを先に並べ、同じ数なら元の順序(新しい順)を保つ。
 */
export function searchEntries(entries: SearchEntry[], query: string): SearchEntry[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const matches: { entry: SearchEntry; titleHits: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    const title = normalize(entry.title);
    const text = normalize(entry.text);
    if (!terms.every((term) => title.includes(term) || text.includes(term))) return;
    matches.push({ entry, titleHits: terms.filter((term) => title.includes(term)).length, index });
  });
  return matches.sort((a, b) => b.titleHits - a.titleHits || a.index - b.index).map(({ entry }) => entry);
}
