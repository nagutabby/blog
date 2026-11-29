// 影で浮かせるデザイン(サイドバー・画面下のバー・検索アイコン・カード・タイムラインで共通)。
// 暗い背景(dracula)でも影が見えるよう、黒の影を濃くしている。
// Tailwindはソース中の文字列を検出してCSSを作るので、クラス名は完全な形で書く。

/** 影で浮かせる */
export const floating = 'shadow-lg shadow-black/60';

/** クリックできる要素: ホバーで少し持ち上げて、影を強くする */
export const floatingHover = 'transition hover:-translate-y-0.5 hover:shadow-xl';

/**
 * 影で浮かせた丸いアイコン(48px)。サイドバー・画面下のバー・フッター・コピーのボタンで共通。
 * cursor-pointer: Tailwind v4 では、button は既定でポインターにならない(リンクはなる)。ホバーで、押せると分かるようにする。
 */
export const floatingCircle = `inline-flex size-12 cursor-pointer items-center justify-center rounded-full ${floating} ${floatingHover}`;
