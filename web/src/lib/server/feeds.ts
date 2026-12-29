import type { Slide } from '$lib/server/slides';
import type { Article, Review } from '$lib/types/blog';
import { generateDescriptionFromText } from '$lib/utils';

const site = 'https://blog.app.nagutabby.uk';

const escapeXml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function sitemapEntry(path: string, lastmod: Date | undefined, type: 'articles' | 'reviews' | 'slides') {
  const modified = lastmod ? `\n    <lastmod>${lastmod.toISOString()}</lastmod>` : '';
  return `<url>\n    <loc>${new URL(`${type}/${path}`, `${site}/`).href}</loc>${modified}\n  </url>`;
}

export function createSitemap(articles: Article[], reviews: Review[], slides: Slide[]) {
  const entries = [
    ...articles.map((post) => sitemapEntry(post.id, post.publishedAt, 'articles')),
    ...reviews.map((post) => sitemapEntry(post.id, post.publishedAt, 'reviews')),
    ...slides.map((slide) => sitemapEntry(slide.id, slide.publishedAt, 'slides'))
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>`;
}

const feedCategories = {
  articles: `<category term="article" label="記事" scheme="${site}" />`,
  reviews: `<category term="review" label="本のレビュー" scheme="${site}/reviews" />`,
  slides: `<category term="slide" label="スライド" scheme="${site}/slides" />`
};

export function createAtomFeed(articles: Article[], reviews: Review[], slides: Slide[], now = new Date()) {
  let latestDate: Date | undefined;
  const createEntry = (
    post: { id: string; title: string; publishedAt: Date },
    body: string,
    type: keyof typeof feedCategories
  ) => {
    const publishedAt = new Date(post.publishedAt);
    if (!latestDate || latestDate < publishedAt) latestDate = publishedAt;
    const publishedDate = publishedAt.toISOString().slice(0, 10);
    return `<entry>\n  <title>${escapeXml(post.title)}</title>\n  <summary type="text"><![CDATA[${generateDescriptionFromText(body)}]]></summary>\n  <link href="${new URL(`/${type}/${post.id}`, site).href}" rel="alternate" />\n  <updated>${publishedAt.toISOString()}</updated>\n  <published>${publishedAt.toISOString()}</published>\n  <id>tag:blog.app.nagutabby.uk,${publishedDate}:/${type}/${post.id}</id>\n  ${feedCategories[type]}\n  </entry>`;
  };
  const entries = [
    ...articles.map((post) => createEntry(post, post.body, 'articles')),
    ...reviews.map((post) => createEntry(post, post.body, 'reviews')),
    // Atomは更新日時が必須なので、発表日の無いスライドは含めない
    ...slides.flatMap((slide) =>
      slide.publishedAt ? [createEntry({ ...slide, publishedAt: slide.publishedAt }, slide.text, 'slides')] : []
    )
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n<link rel="self" href="${site}/atom.xml" type="application/rss+xml" />\n<title>nagutabbyの考え事</title>\n<link href="${site}" />\n<updated>${(latestDate ?? now).toISOString()}</updated>\n<author><name>nagutabby</name></author>\n<id>tag:blog.app.nagutabby.uk,2023-01-01:/</id>\n${entries.join('\n')}\n</feed>`;
}
