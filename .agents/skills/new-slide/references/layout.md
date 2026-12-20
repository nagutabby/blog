# スライドの構成・検証

## テンプレートの使い方

`web/static/content/templates/slide.html` をHTML全体のコピー元にする。CSS・レイアウト・budoux-ja読み込みを変更しない。

使えるスライド種別は、表紙 (`.slide--cover`)、1カラム (`.cols-1`)、2カラム (`.cols-2`)、比較 (`.compare`)、コード (`.code-block`)、表 (`table.simple-table`)、フロー図 (`.flow-diagram`/`.flow-chain`/`.flow-compare`/`.flow-converge`/`.bar-chart`)、カード代替 (`.minimal-list`/`.split-stack`/`.chat-thread`/`.sticky-board`)、数値の縦積み (`.stat-rows`、上から下へ読ませるまとめ・数値の列挙)、高橋メソッド風 (`.slide--impact`)、参考文献 (`ol.references`)。1枚目は表紙とし、出典を書いたときだけ最終ページを参考文献にする。他は内容に必要なものだけを選ぶ。`.slide--impact` は1デッキに1〜2回まで。

見出し直後の本文配置には次のクラスを使う。これらの `gap` は内容ごとに異なるため、必要なら `style="gap:Npx"` で指定する。`.slide-inner`/`.cols-1` の `gap` と別階層なので二重加算にはならない。

- `.content-center`: 図解や短い強調ステートメントを上下左右中央に置く
- `.content-middle`: 本文を左寄せのまま上下中央に置く
- `.content-start`: リード文と箇条書きなどを上から順に読むため、上詰め・左寄せにする

自己紹介の名前や締めの一言など、見出し以外の強調には `.emphasis-text` を使う。フォントの太さや行高を都度インライン指定しない。ページ番号はテンプレートの既存スクリプトに任せる。

実写真やスクリーンショットを使う場合、画像が無ければユーザーに提供を依頼する。実在しない画像パスを埋めない。画像内に第三者の実名があれば公開前に加工を確認する。抽象的な図や実画面の代替表現は [diagrams.md](diagrams.md) を参照する。テンプレートのdata URLによるサンプルSVGは、実画像が無ければプレースホルダーとして残せる。

## 内容検証

`node web/scripts/validate-slide-content.mjs "web/static/content/slides/<id>.html"` は、本文の表記ルールと、デッキ全体の構成・具体性の目安を静的に検査する(ブラウザは使わない)。レイアウト検証の前に実行する。

- `NG`: 半角英数字と日本語の間の半角スペース(`space`)、全角の記号(`symbol-width`)、フッターの備考(`footnote-note`)、日付の形式(`date`)、句点(`period`)、敬体(`polite`)、絵文字(`emoji`)、テンプレートの文言の残り(`placeholder`)、表紙・参考文献・`<title>`・高橋メソッド風の枚数などの構成(`structure`)、見出しの20文字超過(`heading-length`)。1件でもあれば終了コード1になるので、直して再実行する
- `WARN`: 本文の長さ・項目数(`density`)、ファイルパスや識別子の多用・長いコード(`specificity`)、同じ形式の連続(`rhythm`)、ひらがなで終わるh2(`heading-noun`)、同じ出典の繰り返し(`source-repeat`)、数値だけのHTTPステータス(`status-code`)。終了コードには影響しない。意図して残すものは完了報告に理由を書く
- `--fix` を付けると、`space`(半角英数字と日本語の間の半角スペース)だけを自動で削除してから検証する。`node web/scripts/validate-slide-content.mjs --fix "web/static/content/slides/<id>.html"`。日付・句点・構成は意味を変えるため自動修正せず、手で直す
- コード例(`<pre>`)の中は検査しない。ユーザー指定の表記に半角スペースが含まれる要素だけ `data-keep-space` で空白の検査から外せる。問題文の句点は `data-allow-period` で句点の検査から外せる([writing.md](writing.md) を参照)

## 表の配置と幅

- 表(`table.simple-table`)は左右中央に置く。幅は文字数に応じて決まり、最大で親要素の幅(100%)まで。`width: 100%` を指定しない
- テンプレートのCSS(`width: auto; max-width: 100%; margin-inline: auto`)に任せ、表にインラインの `width` や `margin` を足さない
- 列数が少なく内容が短い表は、中央に寄った細い表になる。それで問題ない。幅を広げたいために余白や文字を足さない
- レイアウト検証が、表の左右の余白の差を検査する。ずれていると `NG` になる

## フォントサイズ

1920×1080pxのキャンバス基準。テンプレートの現在値(推奨)と、検証スクリプトが強制する最小値を次に示す。最小値は `web/scripts/slide-font-rules.mjs` の `FONT_RULES` が正本で、この表と揃える。テンプレートのCSSで値を変えるときも、最小値を下回らせない。

| 項目 | セレクタ | 推奨(現在値) | 最小 |
|---|---|---|---|
| 表紙・強調スライドの見出し | `h1` | 72px | 64px |
| スライド見出し | `h2` | 56px | 48px |
| 小見出し(カード・番号リスト・数値リストの見出し) | `h3` | 36〜38px | 34px |
| リード文・表紙サブタイトル | `.lead`, `.slide-subtitle` | 34〜36px | 32px |
| 箇条書き | `ul.bullets li`, `ol.bullets li` | 34px | 30px |
| 本文の説明文(比較・数値リスト・番号リスト・カード・吹き出し・付箋・上下分割) | `.compare-item p`, `.stat-item p`, `.minimal-desc`, `.card-body`, `.split-text`, `.chat-plain`, `.chat-bubble`, `.sticky-note` | 28〜32px | 28px |
| 表のセル | `table.simple-table th, td` | 32px | 28px |
| コード例 | `pre.code-block` | 32px | 28px |
| 参考文献の本文 | `ol.references li` | 32px | 28px |
| ラベル・キャプション・補足(バッジ、タグ、図表キャプション、出典、URL、脚注、ページ番号) | `.badge`, `.split-tag`, `.chat-label`, `.sticky-note-tag`, `.compare-label`, `.flow-compare-tag`, `.flow-caption`, `.bar-chart-label`, 表の `caption`, `figcaption`, `.ref-meta`, `.slide-footer` | 24〜28px | 24px |

- 最小値は聴衆が会場の後方から読める下限。これより小さくしたくなったら、文字を小さくせず文章を削るか枚数を分ける
- 図のノード(`.flow-chain .node` など)は46px前後と大きいため、規則の対象外にしている
- レイアウト検証(下記)が、計算済みの `font-size` で最小値を検査する。違反は `NG` になる

## レイアウト検証

`node web/scripts/validate-slide-layout.mjs "web/static/content/slides/<id>.html"` は `puppeteer-core` でローカルのChrome/Chromiumを使い、各 `.slide` が1920×1080pxに収まるかを実測する。budoux-jaとWebフォント適用後の改行も反映される。文章量、フォントサイズ、画像サイズを変更したら再実行する。

フッター(`.footnote`)が複数行になっていないかも検査する。出典を1件・URLなしに絞り、補足は本文に移して1行にする([writing.md](writing.md) の出典の節を参照)。

`NG` なら該当スライドの文章量・画像サイズを調整して再実行する。最小フォントサイズ違反の場合は、フォントサイズを下げずに文章を削るか分割する。見出しと本文の間隔が不統一なら、`.slide-inner`/`.cols-1`/`.cols-2` 直下の子要素のインライン `margin` と `gap` の二重加算を確認する。Chrome/Chromiumが無く実行できない場合は理由を完了報告に明示する。記事・書評用の `validate-content.sh` はHTML構造を検証しない。
