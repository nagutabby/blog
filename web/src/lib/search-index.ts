import type { SearchEntry } from '$lib/types/search';

let cached: Promise<SearchEntry[]> | undefined;

/** 検索の対象一覧を読み込む。2回目以降は同じ結果を返す(失敗したら次回やり直す) */
export function loadSearchIndex(): Promise<SearchEntry[]> {
  cached ??= fetch('/search-index.json')
    .then((response) => {
      if (!response.ok) throw new Error(`検索の対象一覧を取得できません: ${response.status}`);
      return response.json() as Promise<SearchEntry[]>;
    })
    .catch((error) => {
      cached = undefined;
      throw error;
    });
  return cached;
}

/** テスト用: 読み込み結果を捨てる */
export function resetSearchIndexCache(): void {
  cached = undefined;
}
