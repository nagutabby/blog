export type SearchEntryType = 'article' | 'review' | 'slide';

/** 検索の対象(記事・レビュー・スライド)1件。/search-index.json に出力される */
export type SearchEntry = {
  type: SearchEntryType;
  id: string;
  title: string;
  emoji: string;
  /** 先頭のスラッシュなしのパス。例: articles/my-article */
  path: string;
  /** ISO形式の日付。無ければ省略 */
  publishedAt?: string | undefined;
  /** 検索する本文(記事・レビューはMarkdown、スライドは見えている文字) */
  text: string;
};
