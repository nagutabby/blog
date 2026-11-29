import type { APIRoute } from 'astro';
import { emojiSvg } from '../../../scripts/emoji-svg.mjs';
import { fixedEmojis, emojiFileName } from '$lib/emoji';
import { getAllRawData } from '$lib/server/content';
import { getSlides } from '$lib/server/slides';
import type { Article, Review } from '$lib/types/blog';

export const prerender = true;

export async function getStaticPaths() {
  const articles = (await getAllRawData('articles')) as Article[];
  const reviews = (await getAllRawData('reviews')) as Review[];
  const emojis = new Set<string>(
    [
      ...fixedEmojis,
      ...articles.map((article) => article.emoji),
      ...reviews.map((review) => review.emoji),
      ...getSlides().map((slide) => slide.emoji)
    ].filter(Boolean)
  );
  return [...emojis].map((emoji) => ({ params: { name: emojiFileName(emoji) }, props: { emoji } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(emojiSvg(props.emoji as string), { headers: { 'Content-Type': 'image/svg+xml' } });
