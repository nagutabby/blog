import fs from 'node:fs';
import path from 'node:path';
import { ContentError } from './content';

const slidesDir = path.join(process.cwd(), 'static/content/slides');

export type Slide = { id: string; url: string; title: string };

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

export function slidesFromFiles(files: string[], readHtml?: (file: string) => string): Slide[] {
  return files
    .filter((file) => file.endsWith('.html'))
    .sort()
    .map((file) => {
      const id = file.slice(0, -5);
      return {
        id,
        url: `/content/slides/${file}`,
        title: (readHtml && extractTitle(readHtml(file))) || id
      };
    });
}

export function getSlides(): Slide[] {
  if (!fs.existsSync(slidesDir)) {
    throw new ContentError(500, 'スライドディレクトリが見つかりません');
  }
  return slidesFromFiles(fs.readdirSync(slidesDir), (file) =>
    fs.readFileSync(path.join(slidesDir, file), 'utf-8')
  );
}

export function getSlide(id: string): Slide {
  const slide = getSlides().find((entry) => entry.id === id);
  if (!slide) throw new ContentError(404, `スライドが見つかりません: ${id}`);
  return slide;
}
