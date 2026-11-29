import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeHeadings, pickActive, TOP_BAND } from './toc-highlight';

describe('pickActive', () => {
  const band = 200;
  it.each<[number[], number]>([
    [[900, 1500, 2100], -1], // まだ最初の見出しに達していない
    [[150, 900, 1500], 0], // 範囲の中に入った
    [[-300, 150, 900], 1],
    [[-300, -100, 900], 1], // 見出しが範囲の上へ出た後も、その節を強調し続ける
    [[-900, -300, -100], 2], // 最後の節まで来た
    [[-300, 100, 150], 2], // 範囲の中に複数あれば、一番下(最後に達した)の見出し
    [[199, 200, 201], 0], // 範囲の下端(200)より上かどうかで決める
    [[], -1]
  ])('%j → %i', (tops, expected) => {
    expect(pickActive(tops, band)).toBe(expected);
  });
});

// IntersectionObserver の代わり。要素が領域に入った(出た)通知を、テストから起こす
class FakeObserver {
  static instances: FakeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  constructor(public callback: IntersectionObserverCallback, public options: IntersectionObserverInit) {
    FakeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.push(element);
  }
  disconnect() {
    this.disconnected = true;
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
  /** 領域の下端が bandBottom のとき、target に変化があったという通知 */
  notify(target: Element, bandBottom = 200) {
    this.callback(
      [{ target, isIntersecting: true, rootBounds: { bottom: bandBottom } }] as unknown as IntersectionObserverEntry[],
      this as unknown as IntersectionObserver
    );
  }
}

describe('observeHeadings', () => {
  let headings: HTMLElement[];
  let blocks: HTMLElement[];

  /** 見出しの上端の位置を、スクロール位置に合わせて決める(jsdom にはレイアウトが無いので、差し替える) */
  const layout = (tops: number[]) =>
    headings.forEach((heading, i) => {
      heading.getBoundingClientRect = () => ({ top: tops[i]! }) as DOMRect;
    });

  beforeEach(() => {
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    document.body.innerHTML = '<h2 id="a">A</h2><p id="p1">p</p><h2 id="b">B</h2><p id="p2">p</p><h3 id="c">C</h3>';
    headings = [...document.querySelectorAll<HTMLElement>('h2, h3')];
    blocks = [...document.querySelectorAll<HTMLElement>('p')];
  });
  afterEach(() => vi.unstubAllGlobals());

  const observer = () => FakeObserver.instances[0]!;

  it('見出しと、きっかけ用の要素をすべて監視し、ビューポートの上の範囲(TOP_BAND)だけを領域にする', () => {
    observeHeadings(headings, () => {}, blocks);
    expect(observer().observed).toEqual([...headings, ...blocks]);
    expect(observer().options.rootMargin).toBe(`0px 0px -${(1 - TOP_BAND) * 100}% 0px`);
    expect(observer().options.threshold).toBe(0);
  });

  it('スクロールに応じて、強調する見出しを切り替える', () => {
    const onChange = vi.fn();
    observeHeadings(headings, onChange, blocks);

    layout([900, 1500, 2100]);
    observer().notify(headings[0]!);
    expect(onChange).toHaveBeenLastCalledWith(-1, undefined);

    layout([100, 700, 1300]);
    observer().notify(headings[0]!);
    expect(onChange).toHaveBeenLastCalledWith(0, headings[0]);

    layout([-400, 100, 700]);
    observer().notify(headings[1]!);
    expect(onChange).toHaveBeenLastCalledWith(1, headings[1]);

    // 見出しが画面の外(上)に出ても、その節を強調し続ける
    layout([-800, -300, 300]);
    observer().notify(blocks[1]!);
    expect(onChange).not.toHaveBeenCalledTimes(4);
    expect(onChange).toHaveBeenLastCalledWith(1, headings[1]);

    layout([-1000, -500, 100]);
    observer().notify(headings[2]!);
    expect(onChange).toHaveBeenLastCalledWith(2, headings[2]);

    // 上へ戻ると、前の節に戻る
    layout([-400, 100, 700]);
    observer().notify(headings[1]!);
    expect(onChange).toHaveBeenLastCalledWith(1, headings[1]);
  });

  it('見出しが領域を通らずに飛び越えても(Home/Endキーなど)、本文のブロックの通知で、強調を更新する', () => {
    const onChange = vi.fn();
    observeHeadings(headings, onChange, blocks);

    // 一番下まで飛ぶ: すべての見出しが範囲の上にある。きっかけは、範囲に入った本文のブロック
    layout([-3000, -2000, -1000]);
    observer().notify(blocks[1]!);
    expect(onChange).toHaveBeenLastCalledWith(2, headings[2]);

    // 一番上へ飛ぶ: すべての見出しが範囲の下にある(どの見出しも、範囲を通っていない)
    layout([900, 1500, 2100]);
    observer().notify(blocks[0]!);
    expect(onChange).toHaveBeenLastCalledWith(-1, undefined);
  });

  it('強調する見出しが変わらないときは、通知しない', () => {
    const onChange = vi.fn();
    observeHeadings(headings, onChange, blocks);
    layout([-400, 100, 700]);
    observer().notify(headings[1]!);
    layout([-500, -50, 600]);
    observer().notify(headings[1]!);
    layout([-600, -150, 500]);
    observer().notify(blocks[0]!);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('rootBounds が無い通知でも、ビューポートの高さから範囲を決める', () => {
    const onChange = vi.fn();
    observeHeadings(headings, onChange);
    const band = window.innerHeight * TOP_BAND;
    layout([band - 1, band + 100, band + 200]);
    observer().callback([{ target: headings[0], isIntersecting: true, rootBounds: null }] as unknown as IntersectionObserverEntry[], observer() as unknown as IntersectionObserver);
    expect(onChange).toHaveBeenLastCalledWith(0, headings[0]);
  });

  it('戻り値の関数で、監視をやめる', () => {
    const stop = observeHeadings(headings, () => {}, blocks);
    expect(observer().disconnected).toBe(false);
    stop();
    expect(observer().disconnected).toBe(true);
  });

  it('見出しが無ければ、監視しない', () => {
    observeHeadings([], () => {}, blocks);
    expect(FakeObserver.instances).toHaveLength(0);
  });

  it('IntersectionObserver が使えない環境では、何もしない(エラーにしない)', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const onChange = vi.fn();
    expect(() => observeHeadings(headings, onChange)()).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
  });
});
