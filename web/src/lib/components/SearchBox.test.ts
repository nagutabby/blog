import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import '@testing-library/jest-dom/vitest';
import SearchBox from './SearchBox.svelte';
import { resetSearchIndexCache } from '$lib/search-index';
import type { SearchEntry } from '$lib/types/search';

const entry = (type: SearchEntry['type'], id: string, title: string, text = ''): SearchEntry => ({
  type,
  id,
  title,
  emoji: '📝',
  path: `${type}s/${id}`,
  text
});

const index: SearchEntry[] = [
  entry('article', 'svelte-intro', 'Svelteの話', 'リアクティブ'),
  entry('review', 'reading', '読書について', 'svelte は出てこない本'),
  entry('slide', 'aws-emulator', 'AWS Emulatorを使ってみた', 'ローカルでAWSを再現')
];

const DEBOUNCE_MS = 250;

/** タイマーを進め、fetchなどのPromiseとSvelteの描画を流す */
async function advance(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await tick();
}

describe('ヘッダーの検索欄', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    resetSearchIndexCache();
    fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => index }));
    vi.stubGlobal('fetch', fetchMock);
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const input = () => screen.getByRole('searchbox');
  const type = (value: string) => fireEvent.input(input(), { target: { value } });

  it('入力が止まるまで検索せず、止まったら結果を表示する(debounce)', async () => {
    render(SearchBox);
    await type('svelte');
    await advance(DEBOUNCE_MS - 1);
    expect(screen.queryByRole('list', { name: '検索結果' })).not.toBeInTheDocument();

    await advance(1);
    expect(screen.getByRole('link', { name: /Svelteの話/ })).toHaveAttribute('href', '/articles/svelte-intro');
    // 本文に含まれるレビューも、タイトルに含まれる記事の後に表示される
    expect(screen.getAllByRole('link').map((link) => link.textContent?.trim())).toEqual([
      expect.stringContaining('Svelteの話'),
      expect.stringContaining('読書について')
    ]);
  });

  it('入力のたびに検索を予約し、連続入力では最後の語だけを検索する', async () => {
    render(SearchBox);
    await type('s');
    await advance(100);
    await type('sv');
    await advance(100);
    await type('aws');
    await advance(DEBOUNCE_MS);

    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: /AWS Emulatorを使ってみた/ })).toHaveAttribute('href', '/slides/aws-emulator');
    // 検索の対象一覧は1回だけ取得する
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('記事・レビュー・スライドを対象にし、種類のラベルを表示する', async () => {
    render(SearchBox);
    await type('について');
    await advance(DEBOUNCE_MS);
    expect(screen.getByRole('link', { name: /読書について/ })).toHaveTextContent('レビュー');

    await type('ローカル');
    await advance(DEBOUNCE_MS);
    expect(screen.getByRole('link', { name: /AWS Emulator/ })).toHaveTextContent('スライド');

    await type('リアクティブ');
    await advance(DEBOUNCE_MS);
    expect(screen.getByRole('link', { name: /Svelteの話/ })).toHaveTextContent('記事');
  });

  it('一致するものが無ければ、その旨を表示する', async () => {
    render(SearchBox);
    await type('存在しない語');
    await advance(DEBOUNCE_MS);
    expect(screen.getByText('見つかりませんでした')).toBeInTheDocument();
  });

  it('入力を空にすると候補を消す', async () => {
    render(SearchBox);
    await type('svelte');
    await advance(DEBOUNCE_MS);
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0);

    await type('');
    await advance(DEBOUNCE_MS);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('候補は最大8件で、超えた分は「すべての結果」から見られる', async () => {
    const many = Array.from({ length: 12 }, (_, i) => entry('article', `a${i}`, `共通の題${i}`));
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => many });
    render(SearchBox);
    await type('共通');
    await advance(DEBOUNCE_MS);

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(9); // 候補8件 + すべての結果
    expect(links[8]).toHaveTextContent('すべての結果(12件)');
    expect(links[8]).toHaveAttribute('href', `/search?q=${encodeURIComponent('共通')}`);
  });

  it('Escapeキーで候補を閉じる', async () => {
    render(SearchBox);
    await type('svelte');
    await advance(DEBOUNCE_MS);
    await fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('検索の準備に失敗したら、その旨を表示する', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => [] });
    render(SearchBox);
    await type('svelte');
    await advance(DEBOUNCE_MS);
    expect(screen.getByText(/検索の準備に失敗しました/)).toBeInTheDocument();
  });

  it('/search では、URLの検索語を入力欄に入れる', async () => {
    window.history.replaceState({}, '', '/search?q=svelte');
    render(SearchBox);
    await tick();
    expect(input()).toHaveValue('svelte');
  });

  describe('開閉(最初は検索アイコンだけ)', () => {
    const root = () => input().closest('[data-expanded]') as HTMLElement;

    it('最初はアイコンだけを表示し、入力欄は広げない', () => {
      render(SearchBox);
      expect(root()).toHaveAttribute('data-expanded', 'false');
      expect(root()).toHaveClass('w-12');
      expect(input()).toHaveClass('w-0', 'opacity-0');
    });

    it('閉じている間は、サイドバーと同じ、影で浮かせた丸いアイコンにする', async () => {
      render(SearchBox);
      const label = input().closest('label') as HTMLElement;
      expect(label).toHaveClass('rounded-full', 'shadow-lg', 'bg-base-100');

      // 開いている間は、角を少し丸めた入力欄(影はそのまま)
      await fireEvent.mouseEnter(root());
      expect(label).toHaveClass('rounded-xl', 'shadow-lg');
      expect(label).not.toHaveClass('rounded-full');
    });

    it('ホバーすると入力欄を表示し、外れると閉じる', async () => {
      render(SearchBox);
      await fireEvent.mouseEnter(root());
      expect(root()).toHaveAttribute('data-expanded', 'true');
      expect(root()).toHaveClass('w-full');
      expect(input()).toHaveClass('grow', 'opacity-100');

      await fireEvent.mouseLeave(root());
      expect(root()).toHaveAttribute('data-expanded', 'false');
    });

    it('クリック(フォーカス)すると入力欄を表示し、フォーカスが外れると閉じる', async () => {
      render(SearchBox);
      // アイコンはlabelの中にあるので、クリックすると入力欄にフォーカスが移る
      await fireEvent.focus(input());
      expect(root()).toHaveAttribute('data-expanded', 'true');

      await fireEvent.blur(input());
      expect(root()).toHaveAttribute('data-expanded', 'false');
    });

    it('アイコン(label)をクリックすると入力欄にフォーカスする', async () => {
      render(SearchBox);
      const label = input().closest('label') as HTMLElement;
      await fireEvent.click(label);
      expect(input()).toHaveFocus();
    });

    it('入力が残っている間は、ホバー・フォーカスが外れても開いたままにする', async () => {
      render(SearchBox);
      await type('svelte');
      await fireEvent.mouseEnter(root());
      await fireEvent.mouseLeave(root());
      await fireEvent.blur(input());
      expect(root()).toHaveAttribute('data-expanded', 'true');

      await type('');
      expect(root()).toHaveAttribute('data-expanded', 'false');
    });
  });
});
