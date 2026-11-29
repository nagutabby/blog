/** 一覧(記事・レビュー・スライド・検索結果)の1件 */
export type ListItem = {
  id: string;
  /** 先頭のスラッシュなしのパス。例: articles/my-article */
  path: string;
  emoji: string;
  title: string;
  publishedAt?: Date | string | undefined;
};
