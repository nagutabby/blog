// スライドHTMLの<head>に書くメタデータ(発表日・絵文字)を検証するスクリプト。
// 一覧のカード・詳細のヘッダー・OGP画像に使われるため、どちらも必須。
//   <meta name="date" content="YYYY-MM-DD">   発表日。実在する日付であること
//   <meta name="emoji" content="🧪">          内容に合う絵文字を1つ。Fluent Emoji Flatで表示できること
// 絵文字は web/scripts/emoji-svg.mjs が対応するものだけ使える(対応していないと画像を作れない)。
//
// 使い方:
//   node web/scripts/validate-slide-metadata.mjs web/static/content/slides/<id>.html [...]
//   NGが1件でもあれば終了コード1。validate-slide-content.mjs からも同じ検査が呼ばれる。

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
// @ts-ignore jsdomの型定義パッケージは入れていない
import { JSDOM } from 'jsdom';
import { hasFluentEmoji } from './emoji-svg.mjs';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** @param {string} value YYYY-MM-DD が実在する日付か */
function isRealDate(value) {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === (month ?? 1) - 1 && date.getUTCDate() === day;
}

/**
 * メタデータの問題を、メッセージの配列で返す(空なら問題なし)
 * @param {string} html
 * @returns {string[]}
 */
export function checkSlideMetadata(html) {
  const doc = new JSDOM(html).window.document;
  const problems = [];

  const date = doc.querySelector('meta[name="date"]')?.getAttribute('content')?.trim() ?? '';
  if (!isRealDate(date)) {
    problems.push(
      date
        ? `<meta name="date">の値が実在する YYYY-MM-DD ではありません: "${date}"`
        : '<meta name="date" content="YYYY-MM-DD">で発表日を指定する(必須。一覧のカードに表示される)'
    );
  }

  const emoji = doc.querySelector('meta[name="emoji"]')?.getAttribute('content')?.trim() ?? '';
  if (!emoji) {
    problems.push('<meta name="emoji" content="🧪">で、内容に合う絵文字を1つ指定する(必須。一覧・ヘッダー・OGP画像に使われる)');
  } else if ([...new Intl.Segmenter('ja', { granularity: 'grapheme' }).segment(emoji)].length !== 1) {
    problems.push(`<meta name="emoji">には絵文字を1つだけ指定する: "${emoji}"`);
  } else if (!hasFluentEmoji(emoji)) {
    problems.push(`<meta name="emoji">の「${emoji}」はFluent Emoji Flatで表示できません。別の絵文字を選ぶ`);
  }
  return problems;
}

function main() {
  const targets = process.argv.slice(2);
  if (targets.length === 0) {
    console.error('使い方: node web/scripts/validate-slide-metadata.mjs <path/to/slide.html> [...]');
    process.exitCode = 1;
    return;
  }
  let failed = false;
  for (const target of targets) {
    const absPath = resolve(target);
    if (!existsSync(absPath)) {
      console.error(`NG: ファイルが見つかりません: ${absPath}`);
      failed = true;
      continue;
    }
    const problems = checkSlideMetadata(readFileSync(absPath, 'utf-8'));
    if (problems.length === 0) {
      console.log(`OK: 発表日と絵文字のメタデータは正しく指定されています(${target})`);
      continue;
    }
    failed = true;
    console.log(`NG: ${problems.length}件の問題があります(${target})`);
    for (const problem of problems) console.log(`  - ${problem}`);
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
