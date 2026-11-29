import fs from 'node:fs';
import path from 'node:path';
import { ContentError } from './content';

const slidesDir = path.join(process.cwd(), 'static/content/slides');

// <meta name="emoji"> が無いスライドに使う絵文字
const fallbackEmoji = '📦';

export type Slide = { id: string; url: string; title: string; emoji: string; publishedAt?: Date | undefined; text: string };

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

export function extractTitle(html: string): string | undefined {
  const raw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  if (!raw) return undefined;
  const title = raw
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (whole: string, name: string) => entities[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim();
  return title || undefined;
}

/** <meta name="..." content="..."> のcontentを返す(属性の順序は問わない) */
function metaContent(html: string, name: string): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!new RegExp(`\\bname\\s*=\\s*["']${name}["']`, 'i').test(tag)) continue;
    const value = tag.match(/\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i);
    return (value?.[1] ?? value?.[2])?.trim() || undefined;
  }
  return undefined;
}

/** <meta name="date" content="YYYY-MM-DD"> から発表日を取り出す */
export function extractPublishedAt(html: string): Date | undefined {
  const value = metaContent(html, 'date');
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** スライドに見えている文字(検索用)。script・style・タグは除く */
export function extractText(html: string): string {
  const body = html.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  return body
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (whole: string, name: string) => entities[name] ?? whole)
    .replace(/\s+/g, ' ')
    .trim();
}

/** <meta name="emoji" content="🧪"> から絵文字を取り出す */
export function extractEmoji(html: string): string | undefined {
  return metaContent(html, 'emoji');
}

export function slidesFromFiles(files: string[], readHtml?: (file: string) => string): Slide[] {
  return files
    .filter((file) => file.endsWith('.html'))
    .sort()
    .map((file) => {
      const id = file.slice(0, -5);
      const html = readHtml?.(file);
      return {
        id,
        url: `/content/slides/${file}`,
        title: (html && extractTitle(html)) || id,
        emoji: (html && extractEmoji(html)) || fallbackEmoji,
        publishedAt: html ? extractPublishedAt(html) : undefined,
        text: html ? extractText(html) : ''
      };
    })
    // 発表日の新しい順。発表日が無いスライドは最後にファイル名順で並べる
    .sort((a, b) => (b.publishedAt?.getTime() ?? -Infinity) - (a.publishedAt?.getTime() ?? -Infinity));
}

export function getSlides(): Slide[] {
  if (!fs.existsSync(slidesDir)) {
    throw new ContentError(500, 'スライドディレクトリが見つかりません');
  }
  return slidesFromFiles(fs.readdirSync(slidesDir), (file) => fs.readFileSync(path.join(slidesDir, file), 'utf-8'));
}

export function getSlide(id: string): Slide {
  const slide = getSlides().find((entry) => entry.id === id);
  if (!slide) throw new ContentError(404, `スライドが見つかりません: ${id}`);
  return slide;
}
