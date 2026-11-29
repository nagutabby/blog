---
name: new-slide
description: このブログのプレゼンスライドを新規作成するときに使う。章立てを確認したうえでHTML本文を下書きし、表記・構成の検証、レイアウト検証、PDF化を行う。
---

# プレゼンスライドの新規作成

`web/static/content/slides/<id>.html` を作り、可能なら同名のPDFを書き出す。スライドの見出し・構成・本文はCodexが下書きする。`/slides` への掲載にはPDFが必要。

## 必要な資料

- 作文時は [writing.md](references/writing.md) と [layout.md](references/layout.md) を読む。
- 章立てと情報の粒度を決めるときは [structure.md](references/structure.md) を読む。
- 図表を組むとき、画像・スクリーンショットを扱うときは [diagrams.md](references/diagrams.md) を読む。
- 日本語フォントを同梱するときは [fonts.md](references/fonts.md) を読む。
- `web/static/content/templates/slide.html` は現行のデザイン仕様。HTMLのコピー元として読み、CSS・レイアウト・budoux-ja読み込みを維持する。

## 規約

- `id` は内容を表す日付なしのkebab-caseスラッグ。`web/static/content/slides/` 直下のHTML・PDFと重複させない。記事・書評のidとの重複は問わない。既存ファイルを上書きしない。
- 1枚目は表紙、最終ページは参考文献。間の種別は内容に合わせて選び、全種類を使おうとしない。
- 表のキャプションは `<caption>` で上、図のキャプションは `<figcaption>` で下に置く。`figure img` は `object-fit: contain` を維持する。
- **発表日(`<meta name="date" content="YYYY-MM-DD">`)と絵文字(`<meta name="emoji" content="🧪">`)は必須**。どちらも `<head>` に書く。発表日は実在する日付にし、ユーザーに確認する(推測で埋めない)。絵文字は内容に合うものを1つ選んでユーザーに確認する。Fluent Emoji Flatで表示できるものだけ使え、使えない絵文字は検証スクリプトがNGにする。スライド一覧のカード・詳細のヘッダー・OGP画像に使われる。サムネイルや表紙用の画像ファイルを探したり用意したりせず、必ず絵文字で代替する。
- 実在しない数値・固有名詞・参考文献・画像パスを作らない。実写真が必要で手元に無ければユーザーに提供を依頼する。装飾アイコンが目的なら図を省く選択肢を優先する。

## 手順

1. テーマと発表タイトル案、**発表日**、想定聴衆、伝えたい要点、具体的な数値・コード例・比較対象、参考文献を確認する。すでに分かっていることは聞き直さない。事実関係が曖昧なら推測で埋めない。
2. `web/static/content/slides/` のファイル名を調べ、発表タイトルと重複しないidと、章立て(各スライドの見出しと種別の一覧。[structure.md](references/structure.md) の型を基にする)と、スライドを表す**絵文字**を提案してユーザーに確認する。章立ての了解を得る前に本文を書かない。
3. テンプレートと必要な参照資料を読み、構成と本文を下書きする。表紙、1・2カラム、比較、コード、表、フロー図、高橋メソッド風、参考文献などから内容に合う形式を選ぶ。テンプレートのコンポーネントを使い、`<title>` と表紙の `<h1>` を確定したタイトルに、`<meta name="date">` と `<meta name="emoji">` を確定した発表日と絵文字にする(テンプレートのプレースホルダーのまま残さない)。ページ番号の既存スクリプトには手を加えない。
4. 完成したHTML全体を `<id>.html` として新規保存する。
5. `node web/scripts/validate-slide-metadata.mjs "web/static/content/slides/<id>.html"` を実行する。発表日・絵文字が未指定、形式違い、表示できない絵文字なら `NG` になるので直して再実行する。続けて `node web/scripts/validate-slide-content.mjs "web/static/content/slides/<id>.html"` を実行する。`NG`(表記ルール違反、構成の不備)は直して再実行する。半角スペースの `NG` だけは `--fix` を付けて実行すると自動で直る。`WARN`(本文の長さ、具体的すぎる記述、同じ形式の連続など)は内容を見直し、意図して残すものは完了報告に理由を書く。
6. `node web/scripts/validate-slide-layout.mjs "web/static/content/slides/<id>.html"` を実行する。1920×1080pxからのはみ出しと見出し・本文間隔の不統一があれば、文章量・画像サイズ・配置を直して再実行する。Chrome/Chromiumが無く実行できなければ、その理由を完了報告に記す。
7. 一覧・詳細ページのOGP画像を `node web/scripts/generate-og-images.mjs` で生成し、`web/static/og/slides/<id>.png` が増えたことを確認する(HTMLと一緒にコミットする)。
8. レイアウトが `OK` なら `node web/scripts/export-slide-pdf.mjs "web/static/content/slides/<id>.html"` を実行する。ローカルにGhostscriptがあれば、スクリプトがPDFの `/MediaBox` を `[0 0 1920 1080]` に補正する。Chrome/Chromiumが無くPDF化できなければ、手元での実行コマンドを伝える。
9. HTMLとPDFのパス、内容検証・レイアウト検証・PDF化の結果を報告する。本文はCodexの下書きなので、数値・固有名詞・参考文献の確認をユーザーに依頼する。ユーザーが自分で完成させたスライドについてAI slopのように見えるか点検を依頼した場合は [check-ai-slop](../check-ai-slop/SKILL.md) を使う。

スライドの発表日・絵文字の検証は `validate-slide-metadata.mjs`(内容検証からも呼ばれる)、文章・構成の検証は `validate-slide-content.mjs`、1920×1080pxへの収まりは `validate-slide-layout.mjs` が担う。`validate-content.sh` は記事・書評のfrontmatter専用であり、スライドには使わない。
