// 目次(TOC)で、いま読んでいる節を強調表示するための、IntersectionObserver を使った処理。
//
// ビューポートの上のほう(上から TOP_BAND の範囲)に、見出しが入った(通り過ぎた)位置に応じて、
// 「いま読んでいる節」を決める。
//   - 範囲の下端より上に達した見出しのうち、最後(文書順で一番下)のもの
//     (節の本文が長く、見出しが画面の外に出ても、その節を強調し続ける)
//   - まだ最初の見出しに達していなければ、強調しない
//
// IntersectionObserver は、要素が領域に入った(出た)ときにだけ通知する。見出しだけを監視すると、
// 見出しが領域を通らずに飛び越える(Home/Endキー、スクロールバーの移動など)と、通知が来ず、強調が古いままになる。
// そのため、見出しだけでなく、本文の各ブロックも監視し、どれかが領域に入った(出た)ときに通知を受け、
// 強調する見出しは、通知のたびに、すべての見出しの現在の位置から決め直す。

/** ビューポートの上から、この割合までを「いま読んでいる」範囲とする */
export const TOP_BAND = 0.25;

/**
 * 強調する見出しの番号(無ければ -1)。
 * @param tops 見出しの上端の位置(文書順)
 * @param bandBottom 範囲の下端の位置
 */
export function pickActive(tops: number[], bandBottom: number): number {
  for (let i = tops.length - 1; i >= 0; i--) {
    if (tops[i]! < bandBottom) return i;
  }
  return -1;
}

/**
 * 見出しを監視し、強調する見出しが変わるたびに onChange(番号, 見出し)を呼ぶ(強調なしは -1)。
 * @param headings 目次の見出し(文書順)
 * @param extraTargets 通知のきっかけとして、あわせて監視する要素(本文の各ブロックなど)
 * @returns 監視をやめる関数。IntersectionObserver が使えない環境では、何もしない。
 */
export function observeHeadings(
  headings: HTMLElement[],
  onChange: (index: number, heading: HTMLElement | undefined) => void,
  extraTargets: Element[] = []
): () => void {
  if (typeof IntersectionObserver === 'undefined' || headings.length === 0) return () => {};

  let current = -2;
  const observer = new IntersectionObserver(
    (entries) => {
      // rootMargin を反映した領域の下端。無ければ、ビューポートの高さから求める
      const bandBottom = entries[0]?.rootBounds?.bottom ?? window.innerHeight * TOP_BAND;
      const next = pickActive(
        headings.map((heading) => heading.getBoundingClientRect().top),
        bandBottom
      );
      if (next === current) return;
      current = next;
      onChange(next, headings[next]);
    },
    // 上の TOP_BAND の範囲だけを、監視する領域にする(下の 1 - TOP_BAND は除く)
    { rootMargin: `0px 0px -${Math.round((1 - TOP_BAND) * 100)}% 0px`, threshold: 0 }
  );
  for (const target of [...headings, ...extraTargets]) observer.observe(target);
  return () => observer.disconnect();
}
