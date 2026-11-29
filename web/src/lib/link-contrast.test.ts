import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// リグレッションテスト: リンクの色は、周囲の本文の色と 3:1 以上、背景と 4.5:1 以上の比にする。
// 下線を使わないので、色の差だけでリンクと分かる必要がある(WCAG 1.4.1)。

const css = fs.readFileSync(path.join(process.cwd(), 'src/lib/assets/stylesheets/app.css'), 'utf8');

/** "oklch(64.5% 0.15 301.883)" 形式を、sRGBの相対輝度にする */
function relativeLuminance(oklch: string): number {
  const match = /oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)\s*\)/.exec(oklch);
  if (!match) throw new Error(`oklchとして読めません: ${oklch}`);
  const L = Number(match[1]) / (oklch.includes('%') ? 100 : 1);
  const C = Number(match[2]);
  const hue = (Number(match[3]) * Math.PI) / 180;
  const a = C * Math.cos(hue);
  const b = C * Math.sin(hue);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

// dracula テーマ(daisyUI)の色。ビルド後のCSSの --color-base-content / --color-base-300 と同じ値
const bodyText = 'oklch(97.747% 0.007 106.545)';
const background = 'oklch(24.787% 0.019 277.508)';

const linkColor = /--article-link:\s*(oklch\([^)]*\))/.exec(css)?.[1] ?? '';

describe('本文のリンクの色', () => {
  it('リンクの色が定義されている', () => {
    expect(linkColor).not.toBe('');
  });

  it('周囲の本文の色との比が 3:1 以上', () => {
    expect(contrast(linkColor, bodyText)).toBeGreaterThanOrEqual(3);
  });

  it('背景との比が 4.5:1 以上(本文として読める)', () => {
    expect(contrast(linkColor, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('本文の色(白に近い色)そのものはリンクの色にできない(検証が機能している)', () => {
    expect(contrast(bodyText, bodyText)).toBeLessThan(3);
  });

  it('本文は不透明のbase-content、リンクはこの色を使う', () => {
    expect(css).toMatch(/\.prose\s*{[^}]*--tw-prose-body:\s*var\(--color-base-content\)/);
    expect(css).toMatch(/\.prose\s*{[^}]*--tw-prose-links:\s*var\(--article-link\)/);
  });

  it('リンクに下線を付けない', () => {
    expect(css).toMatch(/\.prose a\s*{[^}]*text-decoration:\s*none/);
    expect(css).toMatch(/\.link\s*{[^}]*text-decoration-line:\s*none/);
  });
});
