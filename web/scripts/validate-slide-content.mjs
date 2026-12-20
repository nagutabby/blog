// スライドHTMLの文章・構成を静的に検証するスクリプト。
// レイアウト(1920x1080pxに収まるか)は validate-slide-layout.mjs の責務で、こちらは
// 本文の表記ルールと、デッキ全体の構成・具体性の目安だけを検証する(ブラウザは使わない)。
// ルールの根拠は .agents/skills/new-slide/references/writing.md と structure.md を参照。
//
// 判定は2段階に分ける。
//   NG  : 表記ルール違反など機械的に直せるもの。1件でもあれば終了コード1。
//   WARN: 構成・具体性の目安(文字数の詰め込み、同じ形式の連続など)。終了コードには影響しない。
//         意図があるなら残してよいが、完了報告で理由を説明する。
//
// 使い方:
//   node web/scripts/validate-slide-content.mjs web/static/content/slides/<id>.html [...]
//   node web/scripts/validate-slide-content.mjs --fix web/static/content/slides/<id>.html
//     --fix は、半角英数字と日本語の間の半角スペース(space)だけを自動で削除してから検証する。
//     日付・句点・構成などは意味を変えるため自動修正せず、NG/WARNとして報告するだけにする。
//   node web/scripts/validate-slide-content.mjs --check-sources web/static/content/slides/<id>.html
//     参考文献の題名がリンク先のページに書かれているかを、ネットワークで照合する(WARNのみ、終了コードには影響しない)。
//     ネットワークを使うため通常の検証には含めない。出典欄と参考文献の表記の一致は、通常の検証で見る。
//
// <pre>(コード例)・<script>・<style> の中身は検証対象外。コード中の日付や空白は自由に書ける。
// ただし出典欄(.footnote)と参考文献(ol.references)の<pre>は検査の回避になるためNG。
// URL(http(s)://で始まる文字列)は、日付・0埋めなどの表記検査から除く。

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';
import { checkSlideMetadata } from './validate-slide-metadata.mjs';

// ひらがな・カタカナ(中点「・」U+30FBを除く)・漢字・々・〆。半角英数字との間の空白を検出する対象
const JA = '\\u3040-\\u309f\\u30a0-\\u30fa\\u30fc-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\u3005\\u3006';
const SPACE_AFTER_ASCII = new RegExp(`([A-Za-z0-9%)\\]}])[ \\u00a0]+([${JA}])`, 'u');
const SPACE_BEFORE_ASCII = new RegExp(`([${JA}])[ \\u00a0]+([A-Za-z0-9(\\[])`, 'u');

// URL(ASCII印字文字の連続)。出典・参考文献のURLは書き換えられないため、表記の検査から除く
const URL_PATTERN = /https?:\/\/[\x21-\x7e]+/g;
const stripUrls = (line) => line.replace(URL_PATTERN, '').trim();

// 括弧(全角・半角)による説明を加えない。例外はコードと出典の題名の中だけ
const PAREN = /[（(]/;

const ISO_DATE = /(?<![\d.])\d{4}[-/.]\d{1,2}[-/.]\d{1,2}(?![\d])/;
// 先頭が0の2桁以上の数字(01, 02, 05日など)。小数(0.5)・桁区切り(3,000)・バージョン(1.02)・時刻の分(9:05)・ハイフン区切り・英字直後は対象外
const ZERO_PADDED = /(?<![\w.:/,-])0\d+(?!\d)/;
// 具体性の無い誇張・定型句(WARN)。writing.md「AI生成コンテンツ特有の表現を避ける」と対応する
const STOCK_PHRASES = [
  /革新的|画期的|劇的|飛躍的|圧倒的|包括的|シームレス|ゲームチェンジャー|次世代/,
  /鍵(?:と|を握)る|強力な/,
  /が重要(?:だ|である)?$|重要な(?:ポイント|役割)/,
  /[3三]つの(?:ポイント|要点|柱|メリット|理由)/,
  /単なる[^。]{0,20}(?:ではなく|でなく)|だけでなく/,
];
const RATING_SYMBOLS = /[◎○△✓✔]/;
const EXCLAMATION = /[！!]/;
const GENERIC_HEADINGS = new Set(['はじめに', 'まとめ', '今日話すこと', '本日の内容', 'アジェンダ', '目次', 'ありがとうございました', 'ご清聴ありがとうございました']);
const MAX_EMPHASIS_PER_SLIDE = 2;
// 見出し(h2と高橋メソッド風のh1)の規則。名詞止めはh2だけ。writing.md「見出し」と対応する
const MAX_HEADING_CHARS = 20;
const FULLWIDTH_SYMBOL = /[\uFF01-\uFF07\uFF0A-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]/gu;
const HIRAGANA_END = /[\u3040-\u309f]$/;
// ひらがなで終わっても名詞(形式名詞など)として読めるもの
const NOUN_END_EXCEPTIONS = /(こと|もの|ため|とき|ところ|ほう|ごと|など|なし|あり|違い|狙い|行い|使い|戻り|流れ|始まり|終わり|備え|考え|答え|分け|とは)$/;
const POLITE_ENDING = /(です|ます|でした|ました|ません|ください)$/;
const EMOJI = /\p{Extended_Pictographic}/u;
const UNNAMED_HTTP_STATUS = /\bHTTP ?[1-5]\d{2}\b(?! [A-Z][a-z]+)/;
const BARE_STATUS_VERB = /(?<![A-Za-z0-9.,])[1-5]\d{2}(?= ?(?:を返す|が返る|で失敗|エラー|ステータス))/;
const FILE_PATH = /[\w.-]+\/[\w./-]+\.[A-Za-z]{1,5}\b/;
const IDENTIFIER = /\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b|\b[A-Za-z][A-Za-z0-9]*_[A-Za-z0-9_]+\b/g;

// テンプレートのプレースホルダー文言。置き換え忘れを検出する
const PLACEHOLDERS = [
  'スライドタイトルを入力',
  'サブタイトルや発表内容',
  '発表者名',
  'セクション見出しを入力',
  '見出しを入力',
  '要点1: 補足説明',
  '数値を入力',
  '出典: 必要な場合はここに記載',
  'example.com',
];

const MAX_IMPACT_SLIDES = 2;
const MAX_BODY_CHARS = 240; // 表紙・参考文献・コード以外の1枚あたりの本文文字数の目安
const MAX_LIST_ITEMS = 5;
const MAX_TABLE_ROWS = 6;
const MAX_CODE_LINES = 10;
const MAX_CODE_LINE_LENGTH = 80;
const MAX_CODE_SLIDE_RATIO = 0.3;
const MAX_IDENTIFIERS_PER_SLIDE = 2;
const MAX_SAME_LAYOUT_RUN = 2;

const INLINE_TAGS = new Set(['SPAN', 'BUDOUX-JA', 'A', 'STRONG', 'EM', 'B', 'I', 'CODE', 'SMALL', 'SUB', 'SUP', 'MARK', 'ABBR']);
const SKIPPED_TAGS = new Set(['PRE', 'SCRIPT', 'STYLE', 'SVG']);

/** 要素の表示テキストを、ブロック要素の境界で行に分けて返す(コード例は除く) */
function collectLines(root) {
  const lines = [];
  let current = '';
  const flush = () => {
    const text = current.replace(/\s+/g, ' ').trim();
    if (text) lines.push(text);
    current = '';
  };
  const walk = (node) => {
    if (node.nodeType === 3) {
      // 改行を含む空白だけのテキストは、HTMLの整形によるもので表示されない
      if (/^\s*$/.test(node.textContent) && node.textContent.includes('\n')) return;
      current += node.textContent;
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toUpperCase();
    // ページ番号は表示時にスクリプトが挿入する値のため検査しない
    if (SKIPPED_TAGS.has(tag) || node.classList.contains('page-number')) {
      flush();
      return;
    }
    const inline = INLINE_TAGS.has(tag);
    if (!inline || tag === 'BR') flush();
    for (const child of node.childNodes) walk(child);
    if (!inline) flush();
  };
  walk(root);
  flush();
  return lines;
}

/** 行の中の最も外側の「…」の範囲を返す(題名の中の「」は入れ子として扱う) */
function quotedSpans(line) {
  const spans = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === '「') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (line[i] === '」' && depth > 0) {
      depth -= 1;
      if (depth === 0) spans.push({ start, end: i + 1 });
    }
  }
  return spans;
}

/** 「社名「題名」」の形の出典を、社名を含めて切り出す(出典: などの前置きは含めない) */
const sourceToken = (line, span) => line.slice(0, span.start).match(/[^\s:：]*$/)[0] + line.slice(span.start, span.end);

const sameUrl = (a, b) => a.replace(/\/$/, '') === b.replace(/\/$/, '');

/** 参考文献(最終ページのol.references li)を、本文のテキストとURLの組にする */
function referenceEntries(slide) {
  return [...slide.querySelectorAll('ol.references li')].map((li) => {
    const text = collectLines(li).join(' ');
    return { text: text.replace(URL_PATTERN, '').replace(/\s+/g, ' ').trim(), urls: text.match(URL_PATTERN) ?? [] };
  });
}

function excerpt(line, index, length = 0) {
  const start = Math.max(0, index - 12);
  return line.slice(start, index + length + 12);
}

/** スライドの主な構成要素から、リズムの検査に使う形式名を返す */
function layoutOf(slide) {
  if (slide.classList.contains('slide--cover')) return 'cover';
  if (slide.classList.contains('slide--impact')) return 'impact';
  if (slide.querySelector('ol.references')) return 'references';
  const candidates = [
    ['pre.code-block', 'code'],
    ['table.simple-table', 'table'],
    ['.bar-chart', 'bar-chart'],
    ['.flow-compare', 'flow-compare'],
    ['.flow-diagram', 'flow-diagram'],
    ['.split-stack', 'split-stack'],
    ['.minimal-list', 'minimal-list'],
    ['.stat-list', 'stat-list'],
    ['.stat-rows', 'stat-rows'],
    ['.chat-thread', 'chat'],
    ['.sticky-board', 'sticky'],
    ['.card-grid', 'card-grid'],
    ['.compare', 'compare'],
    ['ul.bullets, ol.bullets', 'bullets'],
  ];
  for (const [selector, name] of candidates) {
    if (slide.querySelector(selector)) return name;
  }
  return 'other';
}

// タグ・コード・コメントなど、本文のテキストではない部分(自動修正の対象外)
const NON_TEXT = /(<pre\b[\s\S]*?<\/pre>|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>)/;

/**
 * 本文のテキストから、半角英数字と日本語の間の半角スペースを削除する。
 * HTMLの整形やタグは変えない。コード例・data-keep-space を持つ要素の中は触らない。
 * 戻り値は { html, count }。countは削除した箇所の数。
 */
export function fixSpaces(html) {
  let count = 0;
  let keepTag = null; // data-keep-space を持つ要素の閉じタグを待っている間は修正しない
  const countedRemoval = (_match, before, after) => {
    count += 1;
    return before + after;
  };
  const parts = html.split(NON_TEXT).map((part, index) => {
    if (index % 2 === 1) {
      const open = /^<([A-Za-z][\w-]*)\b[^>]*\sdata-keep-space\b[^>]*>$/.exec(part);
      if (open && !part.endsWith('/>')) keepTag = open[1].toLowerCase();
      else if (keepTag && new RegExp(`^</${keepTag}\\s*>$`, 'i').test(part)) keepTag = null;
      return part;
    }
    if (keepTag) return part;
    return part
      .replace(new RegExp(SPACE_AFTER_ASCII.source, 'gu'), countedRemoval)
      .replace(new RegExp(SPACE_BEFORE_ASCII.source, 'gu'), countedRemoval);
  });
  return { html: parts.join(''), count };
}

/**
 * スライドHTMLの文字列を検証し、指摘の配列を返す。
 * 指摘は { level: 'NG' | 'WARN', slide: number | null, rule, message, excerpt }。
 */
export function checkSlideContent(html) {
  const doc = new JSDOM(html).window.document;
  const findings = [];
  const add = (level, slide, rule, message, text = '') =>
    findings.push({ level, slide, rule, message, excerpt: text });

  const slides = [...doc.querySelectorAll('.slide')];
  if (slides.length < 2) {
    add('NG', null, 'structure', `スライドが${slides.length}枚しかありません(表紙を含め2枚以上必要)`);
    return findings;
  }

  // ---- 構成 ----
  const cover = slides[0];
  const coverTitle = cover.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  if (!cover.classList.contains('slide--cover') || !coverTitle) {
    add('NG', 1, 'structure', '1枚目は表紙(.slide--cover)で、h1にタイトルを入れる');
  }
  slides.forEach((slide, i) => {
    if (i > 0 && slide.classList.contains('slide--cover')) {
      add('NG', i + 1, 'structure', '表紙(.slide--cover)は1枚目だけにする');
    }
    if (i < slides.length - 1 && slide.querySelector('ol.references')) {
      add('NG', i + 1, 'structure', '参考文献は最終ページだけにする');
    }
  });
  const last = slides[slides.length - 1];
  // 参考文献は任意。出典(フッターの「出典:」)を1件でも書いたデッキだけ、最終ページを参考文献にする
  const hasReferences = Boolean(last.querySelector('ol.references li'));
  const hasCitation = slides.some((slide) =>
    [...slide.querySelectorAll('.footnote')].some((note) => collectLines(note).some((line) => line.replace(/\s+/g, '').startsWith('出典'))),
  );
  if (hasCitation && !hasReferences) {
    add('NG', slides.length, 'structure', '出典を書いたデッキは、最終ページを参考文献(ol.references)にする');
  }
  const docTitle = doc.title.replace(/\s+/g, ' ').trim();
  if (coverTitle && docTitle !== coverTitle) {
    add('NG', null, 'structure', `<title>と表紙のh1が一致しません: "${docTitle}" / "${coverTitle}"`);
  }
  // 発表日・絵文字のメタデータ(詳細は validate-slide-metadata.mjs)
  for (const problem of checkSlideMetadata(html)) add('NG', null, 'metadata', problem);
  const impactCount = slides.filter((slide) => slide.classList.contains('slide--impact')).length;
  if (impactCount > MAX_IMPACT_SLIDES) {
    add('NG', null, 'structure', `高橋メソッド風(.slide--impact)は${MAX_IMPACT_SLIDES}枚まで(現在${impactCount}枚)`);
  }
  slides.forEach((slide, i) => {
    const layout = layoutOf(slide);
    if (layout === 'cover' || layout === 'impact') return;
    if (!slide.querySelector('h2')?.textContent.trim()) {
      add('NG', i + 1, 'structure', 'h2の見出しがありません');
    }
  });

  // ---- 見出し: 全角20文字以内、名詞で終える ----
  slides.forEach((slide, i) => {
    const layout = layoutOf(slide);
    if (layout === 'cover') return;
    const el = layout === 'impact' ? slide.querySelector('h1') : slide.querySelector('h2');
    const heading = el?.textContent.replace(/\s+/g, '').trim();
    if (!heading) return;
    const length = [...heading].length;
    if (length > MAX_HEADING_CHARS) {
      add('NG', i + 1, 'heading-length', `見出しは${MAX_HEADING_CHARS}文字以内にする(現在${length}文字)。結論や詳細は本文に書く`, heading);
    }
    // 上下左右中央に置く高橋メソッド風は、話し言葉の一言を置くため、名詞で終えることを強制しない
    if (layout !== 'impact' && HIRAGANA_END.test(heading) && !NOUN_END_EXCEPTIONS.test(heading)) {
      add('WARN', i + 1, 'heading-noun', '見出しは名詞で終える。「〜する」「〜が違う」のような動詞・形容詞で終わる文にしない', heading);
    }
  });

  // ---- 出典: 各ページの出典欄は、参考文献の社名・題名を書き換えずに使う(1行1件) ----
  const references = hasReferences ? referenceEntries(last) : [];
  const citedAt = new Map();
  (hasReferences ? slides.slice(0, -1) : slides).forEach((slide, i) => {
    for (const note of slide.querySelectorAll('.footnote')) {
      for (const line of collectLines(note)) {
        // フッターには出典だけを書く。備考・補足は本文に書く
        const key = line.replace(/\s+/g, '');
        if (/^(備考|注|補足|※)/.test(key)) add('NG', i + 1, 'footnote-note', 'フッターには出典だけを書く。備考・補足は本文(図のキャプションやリード文)に書く', line.slice(0, 30));
        // 同じ出典は、最初に使うページに1度だけ示す
        if (key.startsWith('出典')) {
          if (citedAt.has(key)) add('WARN', i + 1, 'source-repeat', `同じ出典は最初のページ(${citedAt.get(key)}枚目)に1度だけ書く`, line.slice(0, 30));
          else citedAt.set(key, i + 1);
        }
        const urls = line.match(URL_PATTERN) ?? [];
        const text = line.replace(URL_PATTERN, '');
        if (urls.length === 0) {
          // URLを書かない出典は、どれかの参考文献の社名・題名と一致していればよい
          for (const span of quotedSpans(text)) {
            const token = sourceToken(text, span);
            if (!references.some((ref) => ref.text.includes(token))) {
              add('NG', i + 1, 'source', '出典の社名・題名が参考文献にない。参考文献の表記をそのまま使う', token);
            }
          }
        }
        for (const url of urls) {
          const entry = references.find((ref) => ref.urls.some((candidate) => sameUrl(candidate, url)));
          if (!entry) {
            add('NG', i + 1, 'source', '出典のURLが参考文献にない。参考文献と同じURLを書く', url);
            continue;
          }
          for (const span of quotedSpans(text)) {
            const token = sourceToken(text, span);
            if (!entry.text.includes(token)) {
              add('NG', i + 1, 'source', '出典の社名・題名が参考文献と違う。参考文献の表記をそのまま使う', token);
            }
          }
        }
      }
    }
  });

  // ---- 表記(全文: 見出し・本文・注記・参考文献) ----
  slides.forEach((slide, i) => {
    const n = i + 1;
    const lines = collectLines(slide).map(stripUrls).filter(Boolean);

    // 出典欄・参考文献は<pre>で包んで検査を回避しない。URLは上の除外で検査対象から外れる
    if (slide.querySelector('.footnote pre, ol.references pre')) {
      add('NG', n, 'source-format', '出典欄・参考文献に<pre>を使わない。URLは<span class="src-url">か通常のテキストで書く');
    }

    // 記号は半角で書く。全角の（）は parenthesis で、全角の英数字は対象外
    for (const line of lines) {
      for (const match of line.matchAll(FULLWIDTH_SYMBOL)) {
        add('NG', n, 'symbol-width', `全角の記号「${match[0]}」を使わない。半角の記号で書く`, excerpt(line, match.index, match[0].length));
      }
    }

    // ユーザーが指定した表記など、意図的に空白を残す要素(data-keep-space)は空白の検査から外す
    const spaceTarget = slide.cloneNode(true);
    spaceTarget.querySelectorAll('[data-keep-space]').forEach((el) => el.remove());
    for (const line of collectLines(spaceTarget).map(stripUrls)) {
      for (const match of line.matchAll(new RegExp(SPACE_AFTER_ASCII.source, 'gu'))) {
        add('NG', n, 'space', '半角英数字と日本語の間に半角スペースを入れない', excerpt(line, match.index, match[0].length));
      }
      for (const match of line.matchAll(new RegExp(SPACE_BEFORE_ASCII.source, 'gu'))) {
        add('NG', n, 'space', '日本語と半角英数字の間に半角スペースを入れない', excerpt(line, match.index, match[0].length));
      }
    }

    // 括弧による説明を加えない。コード(code)は対象外。出典欄・参考文献は、書き換えられない題名の「」の中だけ対象外
    const parenTarget = slide.cloneNode(true);
    parenTarget.querySelectorAll('.footnote, ol.references, code').forEach((el) => el.remove());
    const sourceLines = [...slide.querySelectorAll('.footnote, ol.references')].flatMap((el) => collectLines(el));
    const withoutTitles = (line) => quotedSpans(line).reduceRight((rest, { start, end }) => rest.slice(0, start) + rest.slice(end), line);
    const parenLines = [...collectLines(parenTarget), ...sourceLines.map(withoutTitles)];
    for (const line of parenLines.map(stripUrls)) {
      const paren = PAREN.exec(line);
      if (paren) {
        add('NG', n, 'parenthesis', '括弧による説明を加えない。必要な補足は本文に書き、不要なら削る', excerpt(line, paren.index, 1));
      }
    }

    // 問題文など、句点を例外的に許可する要素(data-allow-period)は句点の検査から外す
    const periodTarget = slide.cloneNode(true);
    periodTarget.querySelectorAll('[data-allow-period]').forEach((el) => el.remove());
    const periodLines = new Set(collectLines(periodTarget).map(stripUrls));

    for (const line of lines) {
      const date = ISO_DATE.exec(line);
      if (date) {
        add('NG', n, 'date', '日付は「YYYY年MM月DD日」の形式にする', date[0]);
      }
      const padded = ZERO_PADDED.exec(line);
      if (padded) {
        add('NG', n, 'zero-pad', '数字を0埋めしない(01→1、05日→5日)', excerpt(line, padded.index, padded[0].length));
      }
      for (const phrase of STOCK_PHRASES) {
        const hit = phrase.exec(line);
        if (hit) add('WARN', n, 'stock-phrase', '具体性の無い定型句。事実・数値・固有名詞で言い換える', hit[0]);
      }
      const symbol = RATING_SYMBOLS.exec(line);
      if (symbol) add('WARN', n, 'symbol', '◎○△✓のような記号評価を使わない。具体的な数値・事実を書く', symbol[0]);
      const bang = EXCLAMATION.exec(line);
      if (bang) add('WARN', n, 'symbol', '感嘆符を使わない', excerpt(line, bang.index, 1));
      const period = periodLines.has(line) ? line.indexOf('。') : -1;
      if (period !== -1) {
        add('NG', n, 'period', '句点「。」を使わない(文は体言止め・言い切りにする)', excerpt(line, period, 1));
      }
      if (POLITE_ENDING.test(line)) {
        add('NG', n, 'polite', '敬体(です・ます)を使わない', line.slice(-16));
      }
      const emoji = EMOJI.exec(line);
      if (emoji) {
        add('NG', n, 'emoji', '絵文字を使わない', excerpt(line, emoji.index, emoji[0].length));
      }
      for (const placeholder of PLACEHOLDERS) {
        if (line.includes(placeholder)) {
          add('NG', n, 'placeholder', 'テンプレートの文言が残っている', placeholder);
        }
      }
      const unnamed = UNNAMED_HTTP_STATUS.exec(line);
      if (unnamed) {
        add('WARN', n, 'status-code', 'HTTPステータスは名称を併記する(例: HTTP 501 Not Implemented)', unnamed[0]);
      }
      const bare = unnamed ? null : BARE_STATUS_VERB.exec(line);
      if (bare) {
        add('WARN', n, 'status-code', '数値だけでは意味が伝わらない。HTTPステータスの名称を併記する', excerpt(line, bare.index, bare[0].length));
      }
    }
  });

  // ---- 具体性・密度(コード例と注記は除く本文) ----
  let codeSlides = 0;
  slides.forEach((slide, i) => {
    const n = i + 1;
    const layout = layoutOf(slide);
    const body = slide.cloneNode(true);
    body.querySelectorAll('.slide-footer').forEach((el) => el.remove());
    const lines = collectLines(body);

    if (layout === 'code') {
      codeSlides += 1;
      for (const pre of slide.querySelectorAll('pre.code-block')) {
        const codeLines = pre.textContent.replace(/\n$/, '').split('\n');
        if (codeLines.length > MAX_CODE_LINES) {
          add('WARN', n, 'specificity', `コード例が長い(${codeLines.length}行)。${MAX_CODE_LINES}行以内に絞る`);
        }
        const longest = Math.max(...codeLines.map((line) => line.length));
        if (longest > MAX_CODE_LINE_LENGTH) {
          add('WARN', n, 'specificity', `コードの1行が長い(${longest}文字)。${MAX_CODE_LINE_LENGTH}文字以内に整形する`);
        }
      }
    }

    if (layout !== 'cover' && layout !== 'references') {
      const chars = lines.join('').length;
      if (chars > MAX_BODY_CHARS) {
        add('WARN', n, 'density', `本文が長い(${chars}文字)。${MAX_BODY_CHARS}文字以内を目安に、削るか分割する`);
      }
      const text = lines.join('\n');
      const path = FILE_PATH.exec(text);
      if (path) {
        add('WARN', n, 'specificity', 'ファイルパスは出典の注記にだけ書く。本文は何が得られたかを書く', path[0]);
      }
      const identifiers = [...new Set(text.match(IDENTIFIER) ?? [])];
      if (identifiers.length > MAX_IDENTIFIERS_PER_SLIDE) {
        add('WARN', n, 'specificity', `コード上の識別子が多い(${identifiers.length}個)。具体的に見せるのはコード例に限る`, identifiers.join(', '));
      }
    }

    const heading = slide.querySelector('h2')?.textContent.replace(/\s+/g, '').trim();
    if (heading && GENERIC_HEADINGS.has(heading)) {
      add('WARN', n, 'generic-heading', '定型の見出し。その枚の結論やトピックを書く', heading);
    }
    const emphasis = slide.querySelectorAll('strong, b, em, mark').length;
    if (emphasis > MAX_EMPHASIS_PER_SLIDE) {
      add('WARN', n, 'emphasis', `強調が多い(${emphasis}箇所)。${MAX_EMPHASIS_PER_SLIDE}箇所以内に絞る`);
    }

    const bulletItems = slide.querySelectorAll('ul.bullets > li, ol.bullets > li').length;
    const minimalItems = slide.querySelectorAll('.minimal-item').length;
    const listItems = Math.max(bulletItems, minimalItems);
    if (listItems > MAX_LIST_ITEMS) {
      add('WARN', n, 'density', `箇条書きが多い(${listItems}項目)。${MAX_LIST_ITEMS}項目以内にする`);
    }
    const tableRows = slide.querySelectorAll('table.simple-table tbody tr').length;
    if (tableRows > MAX_TABLE_ROWS) {
      add('WARN', n, 'density', `表の行が多い(${tableRows}行)。比較軸を絞って${MAX_TABLE_ROWS}行以内にする`);
    }
  });
  if (codeSlides / slides.length > MAX_CODE_SLIDE_RATIO) {
    add('WARN', null, 'specificity', `コード例のスライドが多い(${codeSlides}/${slides.length}枚)。全体の${MAX_CODE_SLIDE_RATIO * 100}%以内を目安にする`);
  }

  // ---- リズム: 同じ形式が3枚以上続かない ----
  const layouts = slides.map(layoutOf);
  let runStart = 0;
  for (let i = 1; i <= layouts.length; i += 1) {
    if (i < layouts.length && layouts[i] === layouts[runStart]) continue;
    const runLength = i - runStart;
    if (runLength > MAX_SAME_LAYOUT_RUN && layouts[runStart] !== 'other') {
      add('WARN', runStart + 1, 'rhythm', `同じ形式(${layouts[runStart]})が${runLength}枚続いている(${runStart + 1}〜${i}枚目)`);
    }
    runStart = i;
  }

  return findings;
}

const normalizeForMatch = (text) => text.normalize('NFKC').replace(/\s+/g, '');

async function fetchPage(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'slide-source-check' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const contentType = res.headers.get('content-type') ?? '';
  return { contentType, body: contentType.includes('html') ? await res.text() : '' };
}

/**
 * 参考文献の題名が、リンク先のページに書かれているかを照合する(ネットワークを使うため --check-sources で実行)。
 * 取得できない・HTML以外・題名が見つからないものは、機械では断定できないためWARNにして目視で確認する。
 * fetchPageは差し替えられる({ contentType, body } を返す関数)。
 */
export async function checkSourcesOnline(html, fetchPageFn = fetchPage) {
  const doc = new JSDOM(html).window.document;
  const slides = [...doc.querySelectorAll('.slide')];
  const slide = slides.length;
  const findings = [];
  const warn = (message, text) => findings.push({ level: 'WARN', slide, rule: 'source-online', message, excerpt: text });
  for (const entry of referenceEntries(slides[slides.length - 1])) {
    const titles = quotedSpans(entry.text).map(({ start, end }) => entry.text.slice(start + 1, end - 1));
    for (const url of entry.urls) {
      let page;
      try {
        page = await fetchPageFn(url);
      } catch (error) {
        warn(`ページを取得できない(${error.message})。題名を目視で確認する`, url);
        continue;
      }
      if (!page.contentType.includes('html')) {
        // PDFなどは題名を省略してよい。題名を書いたときだけ、目視で確認するよう促す
        if (titles.length > 0) warn('HTML以外のため、題名を機械では確認できない。目視で確認するか、題名を省略する', url);
        continue;
      }
      const pageDoc = new JSDOM(page.body).window.document;
      const pageText = normalizeForMatch(`${pageDoc.title} ${pageDoc.documentElement.textContent}`);
      for (const title of titles) {
        if (!pageText.includes(normalizeForMatch(title))) {
          warn('題名がリンク先のページに見つからない。原文の題名と一致しているか確認する', title);
        }
      }
    }
  }
  return findings;
}

function report(path, findings) {
  const sorted = [...findings].sort((a, b) => (a.slide ?? 0) - (b.slide ?? 0));
  for (const f of sorted) {
    const where = f.slide ? `${f.slide}枚目` : '全体';
    const detail = f.excerpt ? ` : ${f.excerpt}` : '';
    console.log(`${f.level}: ${where} [${f.rule}] ${f.message}${detail}`);
  }
  const ng = findings.filter((f) => f.level === 'NG').length;
  const warn = findings.length - ng;
  if (ng === 0) {
    console.log(`OK: 表記ルールの違反はありません(${path})${warn ? `。WARN ${warn}件は意図を確認する` : ''}`);
  } else {
    console.log(`NG: ${ng}件の違反があります(${path})`);
  }
  return ng;
}

async function main() {
  const args = process.argv.slice(2);
  const fix = args.includes('--fix');
  const checkSources = args.includes('--check-sources');
  const targets = args.filter((arg) => !arg.startsWith('--'));
  if (targets.length === 0) {
    console.error('使い方: node web/scripts/validate-slide-content.mjs [--fix] <path/to/slide.html> [...]');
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
    let html = readFileSync(absPath, 'utf-8');
    if (fix) {
      const fixed = fixSpaces(html);
      if (fixed.count > 0) {
        writeFileSync(absPath, fixed.html);
        html = fixed.html;
      }
      console.log(`FIXED: 半角スペースを${fixed.count}箇所削除しました(${target})`);
    }
    if (report(target, checkSlideContent(html)) > 0) failed = true;
    if (checkSources) {
      const online = await checkSourcesOnline(html);
      for (const f of online) console.log(`${f.level}: 参考文献 [${f.rule}] ${f.message} : ${f.excerpt}`);
      console.log(`${online.length === 0 ? 'OK' : 'WARN'}: 参考文献の題名の照合を終えました(${target})`);
    }
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
