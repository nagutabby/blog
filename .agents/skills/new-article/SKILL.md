---
name: new-article
description: このブログの記事を新規作成するときに使う。タイトル・ID・絵文字を決め、本文が空のMarkdownを作る。スライドは作れない(スライドは new-slide を使う)。
---

# 記事の新規作成

`backend/content/articles/` に記事を1件作る。**本文は書かない。** frontmatterと空の本文だけを用意し、執筆はユーザーに任せる。

## 規約

- ファイル名は当日の `YYYY-MM-DD.md`。同日分があれば未使用の `YYYY-MM-DD-N.md` (`N` は2から)を使う。既存ファイルを上書きしない。
- シリーズの記事は `backend/content/articles/<シリーズ名>/` に置く。シリーズ名は英小文字・数字・ハイフンにする。このディレクトリには `_series.md` が必須で、frontmatterに `title`(必須)と `description`(任意)を書く。シリーズに入れるかはユーザーの指定に従う。ファイル名は、直下と全シリーズを通して未使用のものにする。
- `id` は英小文字・数字をハイフンでつないだスラッグで、`backend/content/articles/` と `backend/content/reviews/` の全体で一意にする。両ディレクトリの `id:` を確認する。
- frontmatterは次の4フィールドだけにする。本文や定型見出しは追加しない。

  ```yaml
  ---
  id: kebab-case-english-words
  title: 日本語タイトル
  emoji: 🏳️
  is_draft: true
  ---
  ```

- `is_draft: true` は、空の本文を公開しないために必須。ユーザーが本文を完成させた後に `false` に変更できる。
- 記事のアイコンは画像ファイルではなく、内容に合う絵文字1つを `emoji` に直接書く。`image` フィールドと画像ファイルは使わない。絵文字はサイトがFluent Emoji FlatのSVGで表示するため、Fluent Emoji Flatで表示できるものだけ使える(`web/scripts/emoji-svg.mjs` の `hasFluentEmoji`。検証スクリプトがNGにする)。
- `web/static/content/templates/article.md` は現行のfrontmatterと食い違うため参照しない。

## 手順

1. 記事のテーマを聞く。すでに分かっていることは聞き直さない。
2. 既存の `id:` を確認し、日本語タイトル、重複しないid、内容に合う絵文字(例: 🏳️)を1つ提示してユーザーに確認する。本文は提案しない。
3. 当日の未使用ファイル名を決める。画像の取得やダウンロードはしない。
4. 確定したfrontmatterのみを新規Markdownファイルに書く。`emoji` には確定した絵文字をそのまま書く。
5. `bash .agents/skills/new-article/scripts/validate-content.sh "<作成したファイル>"` を実行し、`OK` になるまでfrontmatterを修正する。本文には手を加えない。
6. ファイルパスと検証結果を報告し、本文はユーザーが書くこと、公開時に `is_draft` を `false` にすることを伝える。ユーザーが本文を書いた後、AI slopのように見えるか点検を依頼した場合は [check-ai-slop](../check-ai-slop/SKILL.md) を使う。

画像ではなく絵文字を選ぶこと。画像パスを捏造しない。
