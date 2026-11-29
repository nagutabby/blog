import { describe, expect, it } from 'vitest';
import { timelineColumn } from './timeline-column';

// リグレッションテスト: 記事が多くて一覧が長くなっても、タイムラインが画面から消えない
// (一覧と同じ高さの枠だと、投稿は先頭の数千pxにしか無く、下へ進むと右側が空になっていた)。
describe.each(['lg', 'md'] as const)('タイムラインの枠(%s)', (breakpoint) => {
  const { wrapper, inner } = timelineColumn[breakpoint];
  const classes = wrapper.split(' ');

  it('スクロールについてくる(sticky)', () => {
    expect(classes).toContain(`${breakpoint}:sticky`);
    expect(classes).toContain(`${breakpoint}:top-6`);
  });

  it('一覧の高さに引き伸ばされず、画面の高さに収める(上限あり)', () => {
    expect(classes).toContain(`${breakpoint}:self-start`);
    expect(classes).toContain(`${breakpoint}:h-[calc(100vh-3rem)]`);
    expect(classes).toContain(`${breakpoint}:max-h-[56rem]`);
  });

  it('小さい画面や短い一覧でも、最小の高さを確保する', () => {
    expect(classes).toContain('min-h-96');
  });

  it('タイムライン本体は枠いっぱいに広げ、投稿は枠の中でスクロールさせる', () => {
    expect(inner).toBe(`${breakpoint}:absolute ${breakpoint}:inset-0`);
  });

  it('一覧の高さに比例する指定(h-full、inset-0 だけの枠)は使わない', () => {
    expect(classes).not.toContain('h-full');
    expect(wrapper).not.toMatch(/(?<!:)absolute/);
  });
});
