// 絵文字(Unicode)から、faviconとOGP画像を生成する。生成物はコミットする(CIにフォント等を要求しない)。
//   node web/scripts/generate-og-images.mjs
// 生成するもの:
//   static/images/site-icon.svg / site-icon.{32,180,192,512}.png  サイトのfavicon・アプリアイコン(絵文字は SITE_EMOJI)
//   static/og/site.png                                            サイト共通のOGP画像
//   static/og/{articles,reviews,slides}/<id>.png                  公開済みの記事・レビュー・スライドごとのOGP画像(絵文字 + タイトル)
// 絵文字・タイトルを変えたら再実行する。

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { listContentFiles } from './content-files.mjs';
import { renderEmojiPng, renderOgPng, emojiSvg } from './emoji-images.mjs';

const SITE_EMOJI = '🐱';
const SITE_NAME = 'nagutabbyの考え事';
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** @param {string} relativePath @param {string | Uint8Array} data */
async function write(relativePath, data) {
  const target = join(webRoot, 'static', relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  console.log(`OK: ${join('static', relativePath)}`);
}

await write('images/site-icon.svg', emojiSvg(SITE_EMOJI));
for (const size of [32, 180, 192, 512]) {
  await write(`images/site-icon.${size}.png`, renderEmojiPng(SITE_EMOJI, size));
}
await write('og/site.png', await renderOgPng({ emoji: SITE_EMOJI, title: SITE_NAME, siteName: 'blog.app.nagutabby.uk' }));

// 公開済みの記事・レビュー: frontmatterのid・title・emoji
for (const type of ['articles', 'reviews']) {
  const directory = resolve(webRoot, '../backend/content', type);
  for (const { path: filePath, filename } of listContentFiles(directory)) {
    const { data } = matter(await readFile(filePath, 'utf8'));
    if (data.is_draft !== false) continue;
    if (!data.id || !data.title || !data.emoji) {
      throw new Error(`公開済みの${type}にはid・title・emojiが必要です: ${filename}`);
    }
    await write(`og/${type}/${data.id}.png`, await renderOgPng({ emoji: data.emoji, title: data.title, siteName: SITE_NAME }));
  }
}

// スライド: ファイル名がid、<title>がタイトル、<meta name="emoji">が絵文字
const slidesDirectory = join(webRoot, 'static/content/slides');
for (const filename of (await readdir(slidesDirectory)).filter((name) => name.endsWith('.html')).sort()) {
  const html = await readFile(join(slidesDirectory, filename), 'utf8');
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim();
  const emoji = html.match(/<meta\s+name="emoji"\s+content="([^"]+)"/i)?.[1];
  if (!title || !emoji) throw new Error(`スライドには<title>と<meta name="emoji">が必要です: ${filename}`);
  await write(`og/slides/${filename.replace(/\.html$/, '')}.png`, await renderOgPng({ emoji, title, siteName: SITE_NAME }));
}
