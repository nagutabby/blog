import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import '@testing-library/jest-dom/vitest';
import InfiniteList from './InfiniteList.svelte';
import type { ListItem } from '$lib/types/list';

const makeItems = (count: number): ListItem[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `post-${i}`,
    path: `articles/post-${i}`,
    emoji: '📝',
    title: `記事${i}`,
    publishedAt: '2026-01-01T00:00:00.000Z'
  }));

// IntersectionObserver の代わり。末尾の目印が画面に入った状態を、テストから作る
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  disconnected = false;
  observed: Element[] = [];
  constructor(private callback: IntersectionObserverCallback, public options?: IntersectionObserverInit) {
    FakeIntersectionObserver.instances.push(this);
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
  /** 目印が画面に入った(出た)ことを通知する */
  trigger(isIntersecting = true) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  static get active() {
    return FakeIntersectionObserver.instances.filter((observer) => !observer.disconnected);
  }
}

/** 目印が画面に入ったことにして、描画を待つ */
async function scrollToEnd() {
  const observers = FakeIntersectionObserver.active;
  expect(observers).toHaveLength(1);
  observers[0]!.trigger();
  await tick();
  await tick();
}

const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent?.trim());

describe('下へスクロールして追加で読み込む一覧', () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('最初は、先頭から batchSize 件だけ表示する', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    expect(titles()).toEqual(Array.from({ length: 10 }, (_, i) => `記事${i}`));
  });

  it('末尾の目印が画面に入るたびに、次の batchSize 件を追加し、順序を保つ', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();

    await scrollToEnd();
    expect(titles()).toEqual(Array.from({ length: 20 }, (_, i) => `記事${i}`));

    await scrollToEnd();
    expect(titles()).toHaveLength(25);
    expect(titles().at(-1)).toBe('記事24');
  });

  it('すべて表示したら、読み込み中の表示と監視をやめる(件数を超えて増えない)', async () => {
    render(InfiniteList, { items: makeItems(12), batchSize: 10 });
    await tick();
    expect(screen.getByRole('status', { name: '読み込み中' })).toBeInTheDocument();

    await scrollToEnd();
    expect(titles()).toHaveLength(12);
    expect(screen.queryByRole('status', { name: '読み込み中' })).not.toBeInTheDocument();
    expect(FakeIntersectionObserver.active).toHaveLength(0);
  });

  it('1回で収まる件数なら、読み込み中の表示も監視もしない', async () => {
    render(InfiniteList, { items: makeItems(10), batchSize: 10 });
    await tick();
    expect(titles()).toHaveLength(10);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(FakeIntersectionObserver.instances).toHaveLength(0);
  });

  it('目印が画面に入っていない通知では、追加しない', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    FakeIntersectionObserver.active[0]!.trigger(false);
    await tick();
    expect(titles()).toHaveLength(10);
  });

  it('追加しても目印がまだ画面内にある場合は、続けて追加できるよう、監視し直す', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    const first = FakeIntersectionObserver.active[0]!;
    await scrollToEnd();
    // 表示件数が変わるたびに、古い監視をやめて、新しく監視する
    expect(first.disconnected).toBe(true);
    expect(FakeIntersectionObserver.active).toHaveLength(1);
    expect(FakeIntersectionObserver.active[0]).not.toBe(first);
  });

  it('画面の少し手前(300px)で読み込みを始める', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    expect(FakeIntersectionObserver.active[0]!.options?.rootMargin).toBe('300px 0px');
  });

  it('一覧の中身が変わったら(検索語の変更など)、先頭から表示し直す', async () => {
    const { rerender } = render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    await scrollToEnd();
    expect(titles()).toHaveLength(20);

    await rerender({ items: makeItems(30).map((item) => ({ ...item, title: `新${item.title}` })), batchSize: 10 });
    await tick();
    expect(titles()).toEqual(Array.from({ length: 10 }, (_, i) => `新記事${i}`));
  });

  it('各項目は、詳細ページへのリンクのカードで、日付も表示する', async () => {
    render(InfiniteList, { items: makeItems(1) });
    await tick();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/articles/post-0');
    expect(screen.getByRole('link')).toHaveTextContent('2026年1月1日');
  });

  it('一覧が空なら、指定の文を表示する', async () => {
    render(InfiniteList, { items: [], emptyMessage: '見つかりません' });
    await tick();
    expect(screen.getByText('見つかりません')).toBeInTheDocument();
    expect(titles()).toEqual([]);
  });

  it('ページ送り(ページ番号・前後のリンク)は表示しない', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('最後のページに進む')).not.toBeInTheDocument();
  });
});

describe('IntersectionObserverが無い環境', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', undefined));
  afterEach(() => vi.unstubAllGlobals());

  it('追加の読み込みを待たず、すべて表示する', async () => {
    render(InfiniteList, { items: makeItems(25), batchSize: 10 });
    await tick();
    expect(titles()).toHaveLength(25);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
