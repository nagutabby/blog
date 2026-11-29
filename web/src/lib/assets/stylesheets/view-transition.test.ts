import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// リグレッションテスト: 画面下のバーは、ページ遷移の間もページ全体のフェードに巻き込まれない
// (巻き込まれると、バーが半透明になって、下のページの内容が一瞬見える)。
const css = fs.readFileSync(path.join(process.cwd(), 'src/lib/assets/stylesheets/app.css'), 'utf8');

describe('画面下のバーのview transition', () => {
  it('最前面のグループにする', () => {
    expect(css).toMatch(/::view-transition-group\(main-nav-bar\)\s*{[^}]*z-index:\s*100/);
  });

  it('前のバーは表示せず、新しいバーはアニメーションなしで即座に表示する', () => {
    expect(css).toMatch(/::view-transition-old\(main-nav-bar\)\s*{[^}]*display:\s*none/);
    expect(css).toMatch(/::view-transition-new\(main-nav-bar\)\s*{[^}]*animation:\s*none/);
  });
});
