import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';
import SearchResults from '../../components/SearchResults.svelte';
import { resetSearchIndexCache } from '$lib/search-index';
import type { SearchEntry } from '$lib/types/search';

const articles: SearchEntry[] = Array.from({ length: 11 }, (_, index) => ({
  type: 'article',
  id: `article-${index}`,
  title: `記事${index}`,
  emoji: '📝',
  path: `articles/article-${index}`,
  publishedAt: '2026-01-01T00:00:00.000Z',
  text: index === 10 ? '別の話題' : 'Svelte の話'
}));
const review: SearchEntry = { type: 'review', id: 'book', title: '本のレビュー', emoji: '📚', path: 'reviews/book', text: '哲学' };
const slide: SearchEntry = { type: 'slide', id: 'deck', title: '発表スライド', emoji: '🧪', path: 'slides/deck', text: '哲学の入門' };

describe('検索結果', () => {
  beforeEach(() => {
    resetSearchIndexCache();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => [...articles, review, slide] })));
    window.history.replaceState({}, '', '/search');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('本文を大文字小文字を区別せず検索する', async () => {
    window.history.replaceState({}, '', '/search?q=svelte');
    render(SearchResults);

    await waitFor(() => expect(screen.getAllByRole('link', { name: /記事/ })).toHaveLength(10));
    expect(screen.queryByText('記事10')).not.toBeInTheDocument();
  });

  it('記事・レビュー・スライドをまとめて検索し、詳細ページへリンクする', async () => {
    window.history.replaceState({}, '', '/search?q=哲学');
    render(SearchResults);

    await waitFor(() => expect(screen.getByRole('link', { name: /本のレビュー/ })).toHaveAttribute('href', '/reviews/book'));
    expect(screen.getByRole('link', { name: /発表スライド/ })).toHaveAttribute('href', '/slides/deck');
    expect(screen.queryByText('記事0')).not.toBeInTheDocument();
  });

  it('検索語が無ければ、すべてを新しい順の一覧で表示する', async () => {
    render(SearchResults);
    await waitFor(() => expect(screen.getAllByRole('link', { name: /記事|レビュー|スライド/ }).length).toBeGreaterThan(0));
  });

  it('検索語なしの全13件(記事11 + レビュー1 + スライド1)は、下へスクロールして追加で表示する', async () => {
    const observers: Array<{ trigger: () => void; disconnected: boolean }> = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        disconnected = false;
        constructor(private callback: IntersectionObserverCallback) {
          observers.push(this);
        }
        observe() {}
        disconnect() {
          this.disconnected = true;
        }
        trigger() {
          this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
        }
      }
    );
    render(SearchResults);

    await waitFor(() => expect(screen.getByText('記事9')).toBeInTheDocument());
    expect(screen.queryByText('記事10')).not.toBeInTheDocument();
    // ページ送りは表示しない
    expect(screen.queryByLabelText('最後のページに進む')).not.toBeInTheDocument();

    observers.filter((observer) => !observer.disconnected)[0]!.trigger();
    await waitFor(() => expect(screen.getByText('記事10')).toBeInTheDocument());
    expect(screen.getByText('本のレビュー')).toBeInTheDocument();
    expect(screen.getByText('発表スライド')).toBeInTheDocument();
  });

  it('一致するものが無ければ、その旨を表示する', async () => {
    window.history.replaceState({}, '', '/search?q=存在しない');
    render(SearchResults);
    await waitFor(() => expect(screen.getByText(/に一致する記事・レビュー・スライドはありません/)).toBeInTheDocument());
  });
});
