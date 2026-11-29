import type { APIRoute } from 'astro';
import { getAllRawData } from '$lib/server/content';
import { getSlides } from '$lib/server/slides';
import type { Article, Review } from '$lib/types/blog';
import type { SearchEntry } from '$lib/types/search';

export const prerender = true;

// 検索の対象(記事・レビュー・スライド)を新しい順に並べたJSON。ヘッダーの検索欄と /search が読み込む。
export const GET: APIRoute = async () => {
  const articles = (await getAllRawData('articles')) as Article[];
  const reviews = (await getAllRawData('reviews')) as Review[];

  const entries: SearchEntry[] = [
    ...articles.map((article) => ({
      type: 'article' as const,
      id: article.id,
      title: article.title,
      emoji: article.emoji,
      path: `articles/${article.id}`,
      publishedAt: article.publishedAt.toISOString(),
      text: article.body
    })),
    ...reviews.map((review) => ({
      type: 'review' as const,
      id: review.id,
      title: review.title,
      emoji: review.emoji,
      path: `reviews/${review.id}`,
      publishedAt: review.publishedAt.toISOString(),
      text: `${review.description}\n${review.body}`
    })),
    ...getSlides().map((slide) => ({
      type: 'slide' as const,
      id: slide.id,
      title: slide.title,
      emoji: slide.emoji,
      path: `slides/${slide.id}`,
      publishedAt: slide.publishedAt?.toISOString(),
      text: slide.text
    }))
  ].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));

  return new Response(JSON.stringify(entries), { headers: { 'Content-Type': 'application/json' } });
};
