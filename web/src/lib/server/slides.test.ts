import { describe, expect, it } from 'vitest';
import { extractEmoji, extractText, extractPublishedAt, extractTitle, slidesFromFiles } from './slides';

describe('スライド一覧', () => {
  it('HTMLだけを名前順にスライドURLへ変換する', () => {
    expect(slidesFromFiles(['zeta.html', 'cover.pdf', 'alpha.html', 'notes.txt'])).toEqual([
      { id: 'alpha', url: '/content/slides/alpha.html', title: 'alpha', emoji: '📦', text: '' },
      { id: 'zeta', url: '/content/slides/zeta.html', title: 'zeta', emoji: '📦', text: '' }
    ]);
  });

  it('HTMLの<title>をスライドのタイトルにする', () => {
    const html = (file: string) => (file === 'a.html' ? '<title> A &amp; B\n C </title>' : '<p>no title</p>');
    expect(slidesFromFiles(['a.html', 'b.html'], html).map((slide) => slide.title)).toEqual(['A & B C', 'b']);
  });

  it('titleが無ければundefinedを返す', () => {
    expect(extractTitle('<html></html>')).toBeUndefined();
  });

  it('<meta name="emoji">を絵文字にし、無ければ📦にする', () => {
    const html: Record<string, string> = { 'a.html': '<meta name="emoji" content="🧪">', 'b.html': '<p>no emoji</p>' };
    expect(slidesFromFiles(['a.html', 'b.html'], (file) => html[file]!).map((slide) => slide.emoji)).toEqual(['🧪', '📦']);
    expect(extractEmoji('<meta content=\'🔥\' name="emoji">')).toBe('🔥');
    expect(extractEmoji('<meta name="description" content="🔥">')).toBeUndefined();
  });

  it('<meta name="date">を発表日にし、新しい順に並べる(日付なしは最後)', () => {
    const html: Record<string, string> = {
      'a.html': '<meta name="date" content="2026-01-05">',
      'b.html': '<meta content="2026-11-19" name="date">',
      'c.html': '<p>no date</p>'
    };
    const slides = slidesFromFiles(['a.html', 'b.html', 'c.html'], (file) => html[file]!);
    expect(slides.map((slide) => slide.id)).toEqual(['b', 'a', 'c']);
    expect(slides[0]!.publishedAt).toEqual(new Date('2026-11-19'));
    expect(slides[2]!.publishedAt).toBeUndefined();
  });

  it('発表日が不正なら無視する', () => {
    expect(extractPublishedAt('<meta name="date" content="2026-13-45">')).toBeUndefined();
    expect(extractPublishedAt('<meta name="date" content="2026/11/19">')).toBeUndefined();
    expect(extractPublishedAt('<meta name="description" content="2026-11-19">')).toBeUndefined();
  });

  it('検索用に、スライドに見えている文字だけを取り出す', () => {
    const html = `<html><head><title>題</title><style>.a{color:red}</style></head><body>
      <!-- メモ --><section class="slide"><h1><budoux-ja>AWS &amp; Docker</budoux-ja></h1><p>本文</p></section>
      <script>const secret = 1;</script></body></html>`;
    expect(extractText(html)).toBe('AWS & Docker 本文');
  });
});
