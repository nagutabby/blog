import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';

// 開発サーバーの依存関係キャッシュが古いと、shikiの読み込みが 504 で失敗する。
// そのときも目次(と、コードのコピーボタン)は作られなければならない(リグレッションテスト)。
vi.mock('shiki', () => {
  throw new Error('Failed to fetch dynamically imported module: shiki.js (504 Outdated Optimize Dep)');
});

const articleHtml = `
  <article id="content">
    <h1 id="intro">はじめに</h1>
    <h2 id="detail">詳細</h2>
    <h3>idの無い見出し</h3>
    <h3 id="note">補足</h3>
    <pre><code class="language-typescript">const a = 1;</code></pre>
  </article>
  <nav class="toc" aria-label="目次"></nav>`;

async function enhance() {
  vi.resetModules();
  await import('./enhance-article');
}

describe('記事の目次', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML = articleHtml;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('shikiを読み込めなくても、見出しから目次を作る', async () => {
    await enhance();
    const links = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLAnchorElement>('.toc a')];
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    // idの無い見出しは目次に含めない。階層に応じて字下げする
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['はじめに', '#intro'],
      ['詳細', '#detail'],
      ['補足', '#note']
    ]);
    expect(document.querySelectorAll<HTMLElement>('.toc li')[1]?.style.marginInlineStart).toBe('0.75rem');
    expect(document.querySelectorAll<HTMLElement>('.toc li')[2]?.style.marginInlineStart).toBe('1.5rem');
  });

  it('shikiを読み込めなくても、コードのコピーボタンは付き、失敗は記録される', async () => {
    await enhance();
    await waitFor(() => expect(document.querySelector('.copy-button')).toBeInTheDocument());
    expect(document.querySelector('.code-wrapper pre code')?.textContent).toBe('const a = 1;');
    expect(console.error).toHaveBeenCalledWith('Failed to load the syntax highlighter:', expect.any(Error));
  });

  describe('ビューポートの位置に応じた強調', () => {
    // 最後に作られた IntersectionObserver を操作する。jsdom にはレイアウトが無いので、見出しの位置は差し替える
    class FakeObserver {
      static instances: FakeObserver[] = [];
      disconnected = false;
      observed: Element[] = [];
      constructor(public callback: IntersectionObserverCallback) {
        FakeObserver.instances.push(this);
      }
      observe(element: Element) {
        this.observed.push(element);
      }
      unobserve() {}
      disconnect() {
        this.disconnected = true;
      }
      takeRecords() {
        return [];
      }
      /** 見出し(idのあるもの)の上端の位置を決めて、領域に変化があったと通知する。領域の下端は 200 */
      scrollTo(tops: number[]) {
        const headings = [...document.querySelectorAll<HTMLElement>('#content h1, #content h2, #content h3')].filter((h) => h.id);
        headings.forEach((heading, i) => {
          heading.getBoundingClientRect = () => ({ top: tops[i] }) as DOMRect;
        });
        this.callback([{ target: headings[0], isIntersecting: true, rootBounds: { bottom: 200 } }] as unknown as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
      }
    }
    const activeLinks = () => [...document.querySelectorAll('.toc a.active')].map((a) => a.getAttribute('href'));

    beforeEach(() => {
      FakeObserver.instances = [];
      vi.stubGlobal('IntersectionObserver', FakeObserver);
    });

    it('いま読んでいる節の目次の項目だけを強調する(.active と aria-current)', async () => {
      await enhance();
      await waitFor(() => expect(document.querySelectorAll('.toc a')).toHaveLength(3));
      const observer = FakeObserver.instances.at(-1)!;

      observer.scrollTo([900, 1500, 2100]);
      expect(activeLinks()).toEqual([]);

      observer.scrollTo([100, 700, 1300]);
      expect(activeLinks()).toEqual(['#intro']);
      expect(document.querySelector('.toc a.active')).toHaveAttribute('aria-current', 'location');

      // スクロールして見出しが範囲の上へ出ても、その節を強調し続け、次の見出しに入ると切り替わる
      observer.scrollTo([-800, -300, 300]);
      expect(activeLinks()).toEqual(['#detail']);
      observer.scrollTo([-1000, -500, 100]);
      expect(activeLinks()).toEqual(['#note']);

      // 強調は常に1つだけ。前の項目の aria-current は外れる
      expect(document.querySelectorAll('.toc a[aria-current]')).toHaveLength(1);
    });

    it('見出しだけでなく、本文の各ブロックも監視する(見出しが領域を飛び越えても、通知を受けるため)', async () => {
      await enhance();
      await waitFor(() => expect(document.querySelectorAll('.toc a')).toHaveLength(3));
      const observed = FakeObserver.instances.at(-1)!.observed;
      for (const element of document.querySelectorAll('#content > *')) expect(observed).toContain(element);
    });

    it('目次を作り直したときは、前の監視をやめる', async () => {
      await enhance();
      await waitFor(() => expect(document.querySelectorAll('.toc a')).toHaveLength(3));
      const first = FakeObserver.instances.at(-1)!;
      // ページ移動(ClientRouter)で、同じモジュールが再実行される
      document.dispatchEvent(new Event('astro:page-load'));
      await waitFor(() => expect(first.disconnected).toBe(true));
      expect(FakeObserver.instances.at(-1)).not.toBe(first);
    });

    it('見出しが無いページへ移動したときは、前の監視をやめ、強調も残さない', async () => {
      await enhance();
      await waitFor(() => expect(document.querySelectorAll('.toc a')).toHaveLength(3));
      const first = FakeObserver.instances.at(-1)!;
      document.body.innerHTML = '<article id="content"><p>本文だけ</p></article><nav class="toc"></nav>';
      document.dispatchEvent(new Event('astro:page-load'));
      await waitFor(() => expect(first.disconnected).toBe(true));
      expect(activeLinks()).toEqual([]);
    });
  });

  it('見出しが無ければ目次は空のまま', async () => {
    document.body.innerHTML = '<article id="content"><p>本文だけ</p></article><nav class="toc"><span>古い目次</span></nav>';
    await enhance();
    await waitFor(() => expect(document.querySelector('.toc')?.children).toHaveLength(0));
  });
});
