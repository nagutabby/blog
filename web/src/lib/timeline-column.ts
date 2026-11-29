// 一覧の右にあるタイムライン(Mastodon)の枠のクラス。
//
// 記事などが無限スクロールで増えると、一覧の高さは数千pxになる。以前は、タイムラインを一覧と同じ高さの枠に
// 入れていたので、投稿(取得は最大10件)は枠の先頭に並ぶだけで、スクロールして下へ進むと、右側には何も
// 表示されなくなっていた。
// 画面の高さの枠にして、スクロールについてくる(sticky)ようにし、投稿は枠の中でスクロールさせる。
//
// lg(2カラムになる幅)で有効にする。Tailwindはソース中の文字列からCSSを作るので、クラス名は完全な形で書く。
export const timelineColumn = {
  lg: {
    wrapper: 'w-full relative min-h-96 lg:sticky lg:top-6 lg:self-start lg:h-[calc(100vh-3rem)] lg:max-h-[56rem]',
    inner: 'lg:absolute lg:inset-0'
  },
  // /search は md で2カラムになる
  md: {
    wrapper: 'w-full relative min-h-96 md:sticky md:top-6 md:self-start md:h-[calc(100vh-3rem)] md:max-h-[56rem]',
    inner: 'md:absolute md:inset-0'
  }
} as const;
