// スライドHTML(1920x1080pxのキャンバスに収まっているか)を実ブラウザで検証するスクリプト。
// budoux-jaの改行処理・実際のフォントメトリクスを反映した実測値で判定するため、
// puppeteer-core(ローカルのGoogle Chrome/Chromiumを操作、バンドルDLなし)で実描画する。
// 図表はHTML/CSSで直接組むのが基本方針のため非同期描画の待ち合わせは不要。
// 画像を<img>で使う場合も、通常の画像と同様に waitUntil: 'load' で読み込み完了を待てば十分。
// @font-face でWebフォントを同梱している場合はフォント読み込みが load イベントをブロックしない
// ことがあるため、document.fonts.ready を待ってから計測する。
// 見出し(h2)と直後の要素との間隔も全スライドで一致しているかを検証する(margin-bottomと
// 親要素のgapが二重に加算される等でスライドごとに間隔がずれた不具合が過去にあったため)。
//
// 使い方:
//   node web/scripts/validate-slide-layout.mjs [path/to/slide.html]
//   最小フォントサイズ(slide-font-rules.mjs)も検査する。
//   (引数省略時は web/static/content/templates/slide.html を検証する)
//
// 前提: ローカルにGoogle Chrome(またはChromium)がインストールされていること。
//   別の場所にある場合は PUPPETEER_EXECUTABLE_PATH で明示する。

import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { FONT_RULES } from './slide-font-rules.mjs';

const OVERFLOW_TOLERANCE_PX = 1; // サブピクセルの丸め誤差を吸収する
const GAP_TOLERANCE_PX = 1; // 見出し-本文間隔の許容誤差(サブピクセルの丸め)

function findChromeExecutable() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((path) => existsSync(path)) ?? null;
}

async function main() {
  const target = process.argv[2] ?? 'web/static/content/templates/slide.html';
  const absPath = resolve(target);

  if (!existsSync(absPath)) {
    console.error(`NG: ファイルが見つかりません: ${absPath}`);
    process.exitCode = 1;
    return;
  }

  const executablePath = findChromeExecutable();
  if (!executablePath) {
    console.error(
      'NG: ローカルにGoogle Chrome/Chromiumが見つかりません。' +
        'PUPPETEER_EXECUTABLE_PATH環境変数でパスを指定してください。'
    );
    process.exitCode = 1;
    return;
  }

  const browser = await puppeteer.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });
    await page.goto(`file://${absPath}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    const slides = await page.evaluate((tolerance) => {
      return Array.from(document.querySelectorAll('.slide')).map((slide, i) => {
        const rect = slide.getBoundingClientRect();
        const overflowX = slide.scrollWidth - slide.clientWidth;
        const overflowY = slide.scrollHeight - slide.clientHeight;

        // 見出し(h2)と直後の要素との間隔(px)。h2が無いスライド(表紙・高橋メソッド風等)はnull
        let headingGap = null;
        const h2 = slide.querySelector('h2');
        const next = h2 ? h2.nextElementSibling : null;
        if (h2 && next) {
          const h2Rect = h2.getBoundingClientRect();
          const nextRect = next.getBoundingClientRect();
          headingGap = Math.round((nextRect.top - h2Rect.bottom) * 100) / 100;
        }

        return {
          index: i + 1,
          renderedWidth: rect.width,
          renderedHeight: rect.height,
          overflowX,
          overflowY,
          overflows: overflowX > tolerance || overflowY > tolerance,
          headingGap,
        };
      });
    }, OVERFLOW_TOLERANCE_PX);

    // 表(table.simple-table)が親要素の左右中央に置かれているかを検査する
    const tableOffCenter = await page.evaluate((tolerance) => {
      const found = [];
      Array.from(document.querySelectorAll('.slide')).forEach((slide, i) => {
        for (const table of slide.querySelectorAll('table.simple-table')) {
          const parent = table.parentElement.getBoundingClientRect();
          const rect = table.getBoundingClientRect();
          const left = rect.left - parent.left;
          const right = parent.right - rect.right;
          if (Math.abs(left - right) > tolerance) found.push({ index: i + 1, left: Math.round(left), right: Math.round(right) });
        }
      });
      return found;
    }, GAP_TOLERANCE_PX);

    // グリッドの列数が項目数より多いと、空の列ができて配置が左右にずれる
    const emptyColumns = await page.evaluate(() => {
      const found = [];
      Array.from(document.querySelectorAll('.slide')).forEach((slide, i) => {
        for (const grid of slide.querySelectorAll('.stat-list, .compare, .card-grid')) {
          const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
          if (columns > grid.children.length) {
            found.push({ index: i + 1, name: grid.className, columns, items: grid.children.length });
          }
        }
      });
      return found;
    });

    // 項目ごとの最小フォントサイズ(slide-font-rules.mjs)を、計算済みのfont-sizeで検査する
    const fontViolations = await page.evaluate((rules) => {
      const found = [];
      Array.from(document.querySelectorAll('.slide')).forEach((slide, i) => {
        for (const rule of rules) {
          for (const el of slide.querySelectorAll(rule.selector)) {
            if (!el.textContent.trim()) continue;
            const size = parseFloat(getComputedStyle(el).fontSize);
            if (size < rule.min) {
              found.push({ index: i + 1, name: rule.name, size, min: rule.min, text: el.textContent.trim().slice(0, 20) });
            }
          }
        }
      });
      return found;
    }, FONT_RULES);

    // フッター(.footnote)は1行に収める。折り返しや複数行の出典・備考はNG
    const footerWraps = await page.evaluate(() => {
      const found = [];
      Array.from(document.querySelectorAll('.slide')).forEach((slide, i) => {
        const note = slide.querySelector('.footnote');
        if (!note || !note.textContent.trim()) return;
        const style = getComputedStyle(note);
        const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.45;
        const lines = Math.round(note.getBoundingClientRect().height / lineHeight);
        if (lines > 1) found.push({ index: i + 1, lines });
      });
      return found;
    });

    if (slides.length === 0) {
      console.error('NG: .slide 要素が1つも見つかりません');
      process.exitCode = 1;
      return;
    }

    let hasError = false;

    for (const s of slides) {
      const sizeOk = Math.abs(s.renderedWidth - 1920) <= OVERFLOW_TOLERANCE_PX
        && Math.abs(s.renderedHeight - 1080) <= OVERFLOW_TOLERANCE_PX;

      if (!sizeOk) {
        console.error(
          `NG: ${s.index}枚目 が1920x1080ではありません(実測 ${s.renderedWidth}x${s.renderedHeight}px)`
        );
        hasError = true;
        continue;
      }

      if (s.overflows) {
        console.error(
          `NG: ${s.index}枚目 の内容がキャンバスからはみ出しています` +
            `(縦の超過: ${s.overflowY}px, 横の超過: ${s.overflowX}px)`
        );
        hasError = true;
      } else {
        console.log(`OK: ${s.index}枚目`);
      }
    }

    // 見出し(h2)と本文の間隔が全スライドで統一されているかを検証する
    const gaps = slides
      .filter((s) => s.headingGap !== null)
      .map((s) => ({ index: s.index, gap: s.headingGap }));

    if (gaps.length > 0) {
      const baseline = gaps[0].gap;
      const inconsistent = gaps.filter((g) => Math.abs(g.gap - baseline) > GAP_TOLERANCE_PX);

      if (inconsistent.length > 0) {
        console.error(`NG: 見出し(h2)と本文の間隔がスライドごとに異なります(基準 ${baseline}px):`);
        for (const g of inconsistent) {
          console.error(`  - ${g.index}枚目: ${g.gap}px`);
        }
        hasError = true;
      } else {
        console.log(`OK: 見出しと本文の間隔は全スライドで統一されています(${baseline}px)`);
      }
    }

    if (tableOffCenter.length > 0) {
      console.error('NG: 表が左右中央に配置されていません:');
      for (const t of tableOffCenter) {
        console.error(`  - ${t.index}枚目: 左の余白 ${t.left}px / 右の余白 ${t.right}px`);
      }
      hasError = true;
    }

    if (emptyColumns.length > 0) {
      console.error('NG: グリッドの列数が項目数より多く、空の列があります:');
      for (const g of emptyColumns) {
        console.error(`  - ${g.index}枚目 .${g.name}: 列${g.columns} / 項目${g.items}`);
      }
      hasError = true;
    }

    if (fontViolations.length > 0) {
      console.error('NG: 最小フォントサイズを下回る箇所があります:');
      for (const v of fontViolations) {
        console.error(`  - ${v.index}枚目 ${v.name}: ${v.size}px < ${v.min}px(「${v.text}」)`);
      }
      hasError = true;
    } else {
      console.log('OK: 全項目が最小フォントサイズ以上です');
    }

    if (footerWraps.length > 0) {
      console.error('NG: フッターが複数行です。出典は1件、URLなし、備考は別の行にしない:');
      for (const f of footerWraps) {
        console.error(`  - ${f.index}枚目: ${f.lines}行`);
      }
      hasError = true;
    } else {
      console.log('OK: フッターはすべて1行です');
    }

    if (hasError) {
      console.error(`NG: ${slides.length}枚中、レイアウトの制約に違反したスライドがあります`);
      process.exitCode = 1;
    } else {
      console.log(`OK: 全${slides.length}枚が1920x1080に収まっています`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('NG: 検証中にエラーが発生しました');
  console.error(err);
  process.exitCode = 1;
});
