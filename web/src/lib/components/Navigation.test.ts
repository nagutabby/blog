import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import '@testing-library/jest-dom/vitest';
import Navigation from './Navigation.svelte';

const links = () => screen.getAllByRole('link');

describe('ナビゲーション(サイドバー)', () => {
  it('ホーム・スライド・レビューへのリンクを、アイコンのみで並べる', () => {
    render(Navigation, { currentPath: '/' });
    expect(links().map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['ホーム', '/'],
      ['スライド', '/slides'],
      ['レビュー', '/reviews']
    ]);
    // 説明はホバー時のツールチップ(daisyUI)で出す
    expect(links().map((link) => link.getAttribute('data-tip'))).toEqual(['ホーム', 'スライド', 'レビュー']);
  });

  it('現在のページの項目を強調する', () => {
    render(Navigation, { currentPath: '/slides/aws-emulator-hands-on' });
    const current = links().filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/slides']);
    expect(current[0]).toHaveClass('bg-secondary');
    expect(links().filter((link) => link.classList.contains('bg-secondary'))).toHaveLength(1);
  });

  it('背景はページと同じbase-300で、各項目は影で浮かせた丸いアイコンにする', () => {
    render(Navigation, { currentPath: '/' });
    expect(screen.getByRole('navigation', { name: 'メインメニュー' })).toHaveClass('bg-base-300');
    for (const link of links()) {
      expect(link).toHaveClass('rounded-full', 'shadow-lg', 'size-12');
      expect(link.querySelector('svg')).not.toBeNull();
    }
  });
});

describe('ナビゲーション(画面下のバー)', () => {
  it('狭い画面でだけ、画面下にstickyで表示する(dock)', () => {
    render(Navigation, { currentPath: '/', variant: 'bar' });
    const nav = screen.getByRole('navigation', { name: 'メインメニュー' });
    // dockは既定でfixed。stickyで上書きして、フッターの下から画面下に貼り付かせる。lg以上ではサイドバーを使うので隠す
    expect(nav).toHaveClass('dock', 'sticky', 'bottom-0', 'lg:hidden');
    // 背景はぼかした半透明。アイコンは不透明の丸+影なので、下を通る内容と区別できる
    expect(nav).toHaveClass('bg-base-300/60', 'backdrop-blur-md');
    // 遷移中にバーが透けないよう、ページ全体のview transitionから切り離す(app.cssで最前面・フェードなしにする)
    expect(nav.style.getPropertyValue('view-transition-name')).toBe('main-nav-bar');
    // サイドバー用のメニュー(縦並びのmenu)にはならない
    expect(nav.querySelector('ul.menu')).toBeNull();
  });

  it('文字は表示せず、アイコンだけを並べる(名前はaria-labelで伝える)', () => {
    const { container } = render(Navigation, { currentPath: '/', variant: 'bar' });
    expect(links().map((link) => [link.getAttribute('aria-label'), link.getAttribute('href')])).toEqual([
      ['ホーム', '/'],
      ['スライド', '/slides'],
      ['レビュー', '/reviews']
    ]);
    expect(links().every((link) => link.textContent?.trim() === '')).toBe(true);
    expect(links().every((link) => link.querySelector('svg') !== null)).toBe(true);
    expect(container.querySelector('.dock-label')).toBeNull();
  });

  it('各項目は、サイドバーと同じ、影で浮かせた丸いアイコンにする', () => {
    render(Navigation, { currentPath: '/', variant: 'bar' });
    for (const link of links()) {
      expect(link).toHaveClass('rounded-full', 'shadow-lg', 'size-12');
      expect(link).toHaveClass(link.hasAttribute('aria-current') ? 'bg-secondary' : 'bg-base-100');
      // dockの項目の既定(下線の印・幅の伸縮)は打ち消す
      expect(link).toHaveClass('flex-none', 'after:hidden');
    }
  });

  it('現在のページの項目を強調する', () => {
    render(Navigation, { currentPath: '/reviews/nicomachean-ethics-vol1', variant: 'bar' });
    const current = links().filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.getAttribute('href'))).toEqual(['/reviews']);
    expect(current[0]).toHaveClass('bg-secondary');
    expect(links().filter((link) => link.classList.contains('bg-secondary'))).toHaveLength(1);
  });

  it('どの項目にも当たらないページでは、強調しない', () => {
    render(Navigation, { currentPath: '/contact', variant: 'bar' });
    expect(links().some((link) => link.hasAttribute('aria-current'))).toBe(false);
  });
});
