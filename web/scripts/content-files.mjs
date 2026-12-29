// backend/content/{articles,reviews} のMarkdownを一覧にする。
// 直下のファイルは単独の投稿、サブディレクトリのファイルはそのディレクトリを1つのシリーズとする投稿。
// サブディレクトリには、シリーズのメタデータを書く _series.md が必須。
// Astroのビルドと、Nodeで動くスクリプトの両方から使う。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

export const seriesMetadataFilename = '_series.md';

/** @typedef {{ slug: string, title: string, description: string }} Series */
/** @typedef {{ path: string, filename: string, series?: Series }} ContentFile */

/** @param {string} directory @param {string} slug @returns {Series} */
function readSeries(directory, slug) {
  const metadataPath = path.join(directory, seriesMetadataFilename);
  if (!existsSync(metadataPath)) {
    throw new Error(`シリーズのディレクトリには${seriesMetadataFilename}が必要です: ${directory}`);
  }
  const { data } = matter(readFileSync(metadataPath, 'utf-8'));
  if (typeof data.title !== 'string' || !data.title.trim()) {
    throw new Error(`titleを指定してください: ${metadataPath}`);
  }
  const description = typeof data.description === 'string' ? data.description : '';
  return { slug, title: data.title, description };
}

/**
 * ファイル名順(同じ名前はパス順)で返す。
 * @param {string} typeDirectory
 * @returns {ContentFile[]}
 */
export function listContentFiles(typeDirectory) {
  /** @type {ContentFile[]} */
  const files = [];
  for (const entry of readdirSync(typeDirectory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const entryPath = path.join(typeDirectory, entry.name);
    if (!entry.isDirectory()) {
      if (entry.name.endsWith('.md')) files.push({ path: entryPath, filename: entry.name });
      continue;
    }

    const series = readSeries(entryPath, entry.name);
    for (const child of readdirSync(entryPath, { withFileTypes: true })) {
      if (child.name.startsWith('.') || child.name === seriesMetadataFilename) continue;
      if (child.isDirectory()) {
        throw new Error(`シリーズの中にディレクトリは作れません: ${path.join(entryPath, child.name)}`);
      }
      if (child.name.endsWith('.md')) {
        files.push({ path: path.join(entryPath, child.name), filename: child.name, series });
      }
    }
  }
  return files.sort((a, b) => compare(a.filename, b.filename) || compare(a.path, b.path));
}

/** @param {string} a @param {string} b */
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
