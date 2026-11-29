import { describe, expect, it } from 'vitest';
import { checkSlideMetadata } from './validate-slide-metadata.mjs';

/** @param {string} meta */
const page = (meta) => `<!DOCTYPE html><html><head><title>テスト</title>${meta}</head><body></body></html>`;
const date = '<meta name="date" content="2026-11-19">';
/** @param {string} value */
const emoji = (value) => `<meta name="emoji" content="${value}">`;

describe('checkSlideMetadata', () => {
  it('発表日と絵文字が正しければ問題なし(VS16付き・ZWJ連結も1つと数える)', () => {
    for (const value of ['🧪', '☁️', '🛠️']) {
      expect(checkSlideMetadata(page(date + emoji(value)))).toEqual([]);
    }
  });

  it('発表日が無い・形式が違う・実在しない日付はNG', () => {
    expect(checkSlideMetadata(page(emoji('🧪')))).toHaveLength(1);
    for (const value of ['YYYY-MM-DD', '2026/11/19', '2026-13-45', '2026-02-30']) {
      const problems = checkSlideMetadata(page(`<meta name="date" content="${value}">${emoji('🧪')}`));
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain('date');
    }
  });

  it('絵文字が無い・空・複数・絵文字でない・非対応はNG', () => {
    expect(checkSlideMetadata(page(date))).toHaveLength(1);
    expect(checkSlideMetadata(page(date + emoji('')))).toHaveLength(1);
    expect(checkSlideMetadata(page(date + emoji('🧪🔥')))[0]).toContain('1つだけ');
    expect(checkSlideMetadata(page(date + emoji('A')))[0]).toContain('表示できません');
  });

  it('両方無ければ2件', () => {
    expect(checkSlideMetadata(page(''))).toHaveLength(2);
  });
});
