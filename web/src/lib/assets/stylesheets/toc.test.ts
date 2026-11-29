import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// リグレッションテスト: 目次の強調(.active)のスタイルが、無効な色の指定になっていない。
// 以前の oklch(var(--s) / 0.5) は daisyUI v4 の書き方で、v5 では無効になり、強調が表示されなかった。
const source = fs.readFileSync(path.join(process.cwd(), 'src/lib/assets/stylesheets/app.css'), 'utf8');
// コメント(以前の書き方の説明を含む)は除いて、実際のスタイルだけを調べる
const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
const rule = /\.article-toc a\.active\s*{([^}]*)}/.exec(css)?.[1] ?? '';

describe('目次の強調のスタイル', () => {
  it('.article-toc a.active のスタイルが定義されている', () => {
    expect(rule).not.toBe('');
  });

  it('daisyUI v5 の色(--color-secondary)を使い、v4 の oklch(var(--s)) は使わない', () => {
    expect(rule).toContain('var(--color-secondary)');
    expect(css).not.toMatch(/oklch\(\s*var\(--s\)/);
  });

  it('背景のマーカーと太字で、目立たせる', () => {
    expect(rule).toMatch(/background:\s*linear-gradient/);
    expect(rule).toMatch(/font-weight:\s*700/);
  });
});

describe('目次の枠の高さ', () => {
  const toc = /\.toc\s*{([^}]*)}/.exec(css)?.[1] ?? '';

  it('固定の高さではなく、最大の高さ(max-height)で決める(項目が少ないときは、その分だけ)', () => {
    expect(toc).toMatch(/max-height:\s*\d+vh/);
    expect(toc).not.toMatch(/(?<!max-)height:/);
    expect(toc).toMatch(/overflow-y:\s*auto/);
  });

  it('最大の高さは、以前(30vh)より大きくする', () => {
    const vh = Number(/max-height:\s*(\d+)vh/.exec(toc)?.[1]);
    expect(vh).toBeGreaterThan(30);
    // 画面の下まで届かない大きさに収める
    expect(vh).toBeLessThanOrEqual(60);
  });
});
