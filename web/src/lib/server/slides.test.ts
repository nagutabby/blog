import { describe, expect, it } from 'vitest';
import { slidesFromFiles } from './slides';

describe('スライド一覧', () => {
  it('HTMLだけを名前順にスライドURLへ変換する', () => {
    expect(slidesFromFiles(['zeta.html', 'cover.pdf', 'alpha.html', 'notes.txt'])).toEqual([
      { id: 'alpha', url: '/content/slides/alpha.html' },
      { id: 'zeta', url: '/content/slides/zeta.html' }
    ]);
  });
});
