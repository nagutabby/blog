import { describe, expect, it } from 'vitest';
import { extractTitle, slidesFromFiles } from './slides';

describe('スライド一覧', () => {
  it('HTMLだけを名前順にスライドURLへ変換する', () => {
    expect(slidesFromFiles(['zeta.html', 'cover.pdf', 'alpha.html', 'notes.txt'])).toEqual([
      { id: 'alpha', url: '/content/slides/alpha.html', title: 'alpha' },
      { id: 'zeta', url: '/content/slides/zeta.html', title: 'zeta' }
    ]);
  });

  it('HTMLの<title>をスライドのタイトルにする', () => {
    const html = (file: string) => (file === 'a.html' ? '<title> A &amp; B\n C </title>' : '<p>no title</p>');
    expect(slidesFromFiles(['a.html', 'b.html'], html).map((slide) => slide.title)).toEqual(['A & B C', 'b']);
  });

  it('titleが無ければundefinedを返す', () => {
    expect(extractTitle('<html></html>')).toBeUndefined();
  });
});
