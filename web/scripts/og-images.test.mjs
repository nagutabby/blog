import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';
import { describe, expect, it } from 'vitest';
import { listContentFiles } from './content-files.mjs';

// OGP画像はCIにフォントが無いため手元で生成してコミットする。コミット漏れをここで検出する(生成: node scripts/generate-og-images.mjs)
const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ogDirectory = join(webRoot, 'static/og');

/** @param {string} directory @param {string} extension */
const filesWith = (directory, extension) => readdirSync(directory).filter((name) => name.endsWith(extension)).sort();

/** @param {'articles' | 'reviews'} type @returns {string[]} 公開済みの記事・レビューのid */
function publishedIds(type) {
  const directory = resolve(webRoot, '../backend/content', type);
  return listContentFiles(directory)
    .map((file) => matter(readFileSync(file.path, 'utf8')).data)
    .filter((data) => data.is_draft === false)
    .map((data) => data.id);
}

const targets = {
  slides: filesWith(join(webRoot, 'static/content/slides'), '.html').map((name) => name.replace(/\.html$/, '')),
  articles: publishedIds('articles'),
  reviews: publishedIds('reviews'),
};

describe('OGP画像のコミット漏れ', () => {
  for (const [type, ids] of Object.entries(targets)) {
    it(`公開済みの${type}すべてに static/og/${type}/<id>.png がある`, () => {
      const missing = ids.filter((id) => {
        try {
          return statSync(join(ogDirectory, type, `${id}.png`)).size === 0;
        } catch {
          return true;
        }
      });
      expect(missing, `未生成のOGP画像: ${missing.join(', ')}。node scripts/generate-og-images.mjs を実行してコミットする`).toEqual([]);
    });
  }
});
