// 詳細ページ(記事・レビュー)の、本文と目次(TOC)のレイアウトのクラス。
//
// 本文と目次を1つのグループ(2カラムのグリッド)にして、下の余白(mb-10)を共通にする(一覧ページと同じ作り)。
// 目次は、本文を読み進める間、画面の上(top-6)についてくる(sticky)。
// 上の余白は、ヘッダーとタイトルから少し離すため、大きめにする(pt-16)。
// 狭い画面では、目次を本文の上に置く(flex-col-reverse)。
// Tailwindはソース中の文字列からCSSを作るので、クラス名は完全な形で書く。
export const detailLayout = {
  main: 'container px-3 md:px-10 pt-16 pb-10 mx-auto',
  group: 'flex flex-col-reverse lg:grid lg:grid-cols-[63%_33%] lg:justify-between gap-10 lg:gap-0 mb-10',
  body: 'flex flex-wrap gap-5 justify-center w-full min-w-0',
  toc: 'w-full prose lg:sticky lg:top-6 lg:self-start'
} as const;
