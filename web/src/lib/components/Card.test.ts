import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';
import Card from './Card.svelte';
import BookInfo from './BookInfo.svelte';

describe('一覧のカード', () => {
  const props = { id: 'my-post', url: 'articles/my-post', emoji: '🧭', title: '記事のタイトル', publishedAt: new Date('2026-09-07') };

  it('絵文字・日付・タイトルを表示し、詳細ページへリンクする', () => {
    render(Card, props);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/articles/my-post');
    expect(link).toHaveTextContent('記事のタイトル');
    expect(link).toHaveTextContent('2026年9月7日');
    expect(link.querySelector('img')).toHaveAttribute('src', '/emoji/1F9ED.svg');
  });

  it('サイドバーなどと同じ、影で浮かせるスタイルにする(ホバーで持ち上げる)', () => {
    render(Card, props);
    const card = screen.getByRole('link').querySelector('article');
    expect(card).toHaveClass('shadow-lg', 'shadow-black/60', 'hover:-translate-y-0.5', 'hover:shadow-xl');
    expect(card).not.toHaveClass('shadow-xl');
  });
});

describe('書籍情報のカード', () => {
  it('影で浮かせるスタイルにする', () => {
    const { container } = render(BookInfo, { title: '本', description: '説明', jpECode: '123' });
    expect(container.querySelector('.card')).toHaveClass('shadow-lg', 'shadow-black/60');
    expect(container.querySelector('.card')).not.toHaveClass('shadow-sm');
  });
});
