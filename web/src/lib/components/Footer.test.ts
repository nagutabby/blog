import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';
import Footer from './Footer.svelte';

const links = () => screen.getAllByRole('link');

describe('フッター', () => {
  it('Contact・Mastodon・GitHub・RSSへのリンクを並べる', () => {
    render(Footer);
    expect(links().map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['Contact', '/contact'],
      ['Mastodon', 'https://mastodon.social/@nagutabby'],
      ['GitHub', 'https://github.com/nagutabby'],
      ['RSS', '/atom.xml']
    ]);
  });

  it('外部へのリンクは別タブで開き、Mastodonにはrel="me"を付ける', () => {
    render(Footer);
    const byLabel = (label: string) => links().find((link) => link.getAttribute('aria-label') === label)!;
    expect(byLabel('Contact')).not.toHaveAttribute('target');
    expect(byLabel('GitHub')).toHaveAttribute('target', '_blank');
    expect(byLabel('Mastodon')).toHaveAttribute('rel', 'me');
  });

  it('文字は表示せず、アイコンだけを並べる', () => {
    const { container } = render(Footer);
    expect(links().every((link) => link.textContent?.trim() === '')).toBe(true);
    expect(links().every((link) => link.querySelector('svg path') !== null)).toBe(true);
    // 以前の見出し(CONTACTなど)は残さない
    expect(container.querySelector('.footer-title')).toBeNull();
    expect(container).not.toHaveTextContent(/contact|mastodon|github|rss/i);
  });

  it('ホバーでツールチップに名前を出す(daisyUI)', () => {
    render(Footer);
    for (const link of links()) {
      expect(link).toHaveClass('tooltip');
      expect(link.getAttribute('data-tip')).toBe(link.getAttribute('aria-label'));
    }
  });

  it('サイドバーと同じ、影で浮かせた丸いアイコンにする', () => {
    render(Footer);
    for (const link of links()) {
      expect(link).toHaveClass('rounded-full', 'size-12', 'shadow-lg', 'shadow-black/60', 'bg-base-100');
    }
  });

  it('flex要素で、幅は項目に合わせ(w-fit)、ページ内で中央に置き、下に余白を取る', () => {
    render(Footer);
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveClass('flex', 'w-fit', 'self-center', 'mb-6');
    // 幅を広げる指定(daisyUIのfooterのgrid、container、割合の幅)を使わない
    expect(footer).not.toHaveClass('footer', 'w-full', 'container');
  });
});
