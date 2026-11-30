// スライドの項目ごとの最小フォントサイズ(px、1920x1080pxのキャンバス基準)。
// validate-slide-layout.mjs が実ブラウザの計算済みfont-sizeで検査する。
// 値の根拠と推奨値は .agents/skills/new-slide/references/layout.md の「フォントサイズ」を参照。
// ルールを変えるときは、同ファイルの表とテンプレート(slide.html)の値も揃える。

export const FONT_RULES = [
  { name: '表紙・強調スライドの見出し(h1)', selector: 'h1', min: 64 },
  { name: 'スライド見出し(h2)', selector: 'h2', min: 48 },
  { name: '小見出し(h3)', selector: 'h3', min: 34 },
  { name: 'リード文・表紙サブタイトル', selector: '.lead, .slide-subtitle', min: 32 },
  { name: '箇条書き', selector: 'ul.bullets li, ol.bullets li', min: 30 },
  {
    name: '本文の説明文(比較・数値リスト・番号リスト・カード・吹き出し・付箋・対比文)',
    selector: '.compare-item p, .stat-item p, .minimal-desc, .card-body, .statement-text, .chat-plain, .chat-bubble, .sticky-note',
    min: 28,
  },
  { name: '表のセル', selector: 'table.simple-table th, table.simple-table td', min: 28 },
  { name: 'コード例', selector: 'pre.code-block', min: 28 },
  { name: '参考文献の本文', selector: 'ol.references li', min: 28 },
  {
    name: 'ラベル・キャプション・補足(バッジ・タグ・図表キャプション・出典・URL・脚注・ページ番号)',
    selector:
      '.badge, .statement-tag, .chat-label, .sticky-note-tag, .compare-label, .flow-compare-tag, .flow-caption, .bar-chart-label, ' +
      'table.simple-table caption, figcaption, .ref-meta, .slide-footer, .footnote, .page-number',
    min: 24,
  },
];
