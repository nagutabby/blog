import { convertMarkdownToHtml } from '$lib/markdown';
import matter from 'gray-matter';
import fs from 'node:fs';
import { listContentFiles, type Series } from '../../../scripts/content-files.mjs';
import path from 'node:path';
import type { Article, Review } from '$lib/types/blog';
import memoize from 'lodash.memoize';

type ContentType = 'articles' | 'reviews';

// Markdown+frontmatter source shared by Astro and the Worker metadata
// generator. Overridable via CONTENT_DIR; otherwise resolved relative to
// process.cwd(), which Astro and pnpm set
// to the web/ project root for dev, build, and preview alike. Deliberately
// NOT resolved from import.meta.url: Vite bundles this module into a
// server chunk at build time, at an unrelated path/depth, so a path
// relative to *this source file* breaks once bundled.
const CONTENT_DIR = process.env.CONTENT_DIR ?? path.resolve(process.cwd(), '../backend/content');

class ContentNotFoundError extends Error {}

export class ContentError extends Error {
  constructor(public status: number, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ContentError';
  }
}

// Articles and reviews are named by their publish date (YYYY-MM-DD.md),
// with an optional "-N" suffix to disambiguate multiple
// posts published on the same date.
const filenameDatePattern = /^(\d{4}-\d{2}-\d{2})(-\d+)?\.md$/;

// parsePublishedAtFromFilename derives a post's publish date from its
// filename, which is the source of truth now that frontmatter no longer
// carries a publishedAt field.
const parsePublishedAtFromFilename = (filename: string): Date => {
  const match = filenameDatePattern.exec(filename);
  if (!match) {
    throw new Error(`filename "${filename}" is not in YYYY-MM-DD[-N].md format`);
  }
  return new Date(match[1]!);
};

type MarkdownEntry = {
  id: string;
  sequence: number;
  series: Series | undefined;
  publishedAt: Date;
  parsed: ReturnType<typeof matter>;
};

const readMarkdownFile = (filePath: string) => {
  const raw = fs.readFileSync(filePath, 'utf-8');
  return matter(raw);
};

// is_draft defaults to true (fail closed) so a post missing the field, or
// with a malformed value, never publishes by accident.
const isDraftEntry = (parsed: ReturnType<typeof matter>): boolean =>
  typeof parsed.data.is_draft === 'boolean' ? parsed.data.is_draft : true;

const listMarkdownEntries = (contentType: ContentType): MarkdownEntry[] =>
  listContentFiles(path.join(CONTENT_DIR, contentType))
    .map(({ path: filePath, filename, series }) => {
      const publishedAt = parsePublishedAtFromFilename(filename);
      const parsed = readMarkdownFile(filePath);
      // 同じ日の投稿は、番号なしが1件目で、-2, -3 と続く
      const sequence = Number(filenameDatePattern.exec(filename)?.[2]?.slice(1) ?? 1);
      return { id: parsed.data.id ?? '', sequence, series, publishedAt, parsed };
    })
    .filter((entry) => !isDraftEntry(entry.parsed));

const findMarkdownEntryById = (contentType: ContentType, id: string): MarkdownEntry => {
  const entry = listMarkdownEntries(contentType).find((e) => e.id === id);
  if (!entry) {
    throw new ContentNotFoundError(`content not found: ${contentType}/${id}`);
  }
  return entry;
};

const toArticle = (entry: MarkdownEntry): Article => ({
  id: entry.id,
  body: entry.parsed.content,
  title: entry.parsed.data.title ?? '',
  emoji: entry.parsed.data.emoji ?? '',
  publishedAt: entry.publishedAt
});

const toReview = (entry: MarkdownEntry): Review => ({
  id: entry.id,
  body: entry.parsed.content,
  title: entry.parsed.data.title ?? '',
  description: entry.parsed.data.description ?? '',
  jp_e_code: entry.parsed.data.jp_e_code ?? '',
  emoji: entry.parsed.data.emoji ?? '',
  rating: entry.parsed.data.rating ?? 0,
  publishedAt: entry.publishedAt
});

// Newest first, keeping same-date entries in their filename order.
const byPublishedAtDescending = <T extends { publishedAt: Date }>(a: T, b: T) =>
  b.publishedAt.getTime() - a.publishedAt.getTime();

const listArticles = (): Article[] =>
  listMarkdownEntries('articles').map(toArticle).sort(byPublishedAtDescending);

const listReviews = (): Review[] =>
  listMarkdownEntries('reviews').map(toReview).sort(byPublishedAtDescending);

const getAllRawDataImpl = async (type: ContentType): Promise<(Article | Review)[]> => {
  try {
    return type === 'articles' ? listArticles() : listReviews();
  } catch (cause) {
    throw new ContentError(500, 'コンテンツの取得に失敗しました', { cause });
  }
};

export const getAllRawData = memoize(getAllRawDataImpl);

export const getAllHTMLData = async (type: ContentType) => {
  const allData = await getAllRawData(type);
  return Promise.all(
    allData.map(async (data) => ({
      ...data,
      body: await convertMarkdownToHtml(data.body)
    }))
  );
};

export type AdjacentPost = { id: string; title: string; emoji: string };
export type AdjacentPosts = { prev?: AdjacentPost | undefined; next?: AdjacentPost | undefined };

const toAdjacentPost = (entry: MarkdownEntry | undefined): AdjacentPost | undefined =>
  entry && { id: entry.id, title: entry.parsed.data.title ?? '', emoji: entry.parsed.data.emoji ?? '' };

const byPublishedAtAscending = (a: MarkdownEntry, b: MarkdownEntry) =>
  a.publishedAt.getTime() - b.publishedAt.getTime() || a.sequence - b.sequence;

export type PostSeries = Series & { posts: AdjacentPost[] };

// 投稿が属するシリーズと、その公開している投稿(古い順)。シリーズでなければ undefined。
export const getSeries = (id: string, type: ContentType): PostSeries | undefined => {
  const entries = listMarkdownEntries(type);
  const series = entries.find((entry) => entry.id === id)?.series;
  if (!series) return undefined;

  const posts = entries
    .filter((entry) => entry.series?.slug === series.slug)
    .sort(byPublishedAtAscending)
    .map((entry) => toAdjacentPost(entry)!);
  return { ...series, posts };
};

// 公開している同じ種類の投稿を投稿日の順に並べて、前(1つ古い)と次(1つ新しい)を返す。
export const getAdjacentPosts = (id: string, type: ContentType): AdjacentPosts => {
  const entries = listMarkdownEntries(type).sort(byPublishedAtAscending);
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) return {};

  return { prev: toAdjacentPost(entries[index - 1]), next: toAdjacentPost(entries[index + 1]) };
};

export const getHTMLData = async (id: string, type: ContentType): Promise<Article | Review> => {
  try {
    if (type === 'articles') {
      const article = toArticle(findMarkdownEntryById('articles', id));
      article.body = await convertMarkdownToHtml(article.body);
      return article;
    }

    const review = toReview(findMarkdownEntryById('reviews', id));
    review.body = await convertMarkdownToHtml(review.body);
    return review;
  } catch (err) {
    if (err instanceof ContentNotFoundError) {
      throw new ContentError(404, `記事が見つかりません: ${id}`);
    }
    if (err instanceof ContentError) throw err;
    throw new ContentError(500, 'コンテンツの取得に失敗しました', { cause: err });
  }
};
