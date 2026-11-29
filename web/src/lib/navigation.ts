export type NavSection = 'home' | 'slides' | 'reviews';

/** 現在のパスから、サイドバーで強調表示する項目を決める */
export function navSection(pathname: string): NavSection | undefined {
  const path = pathname.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '').replace(/\/$/, '') || '/';
  const under = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  if (under('/slides')) return 'slides';
  if (under('/reviews')) return 'reviews';
  // 記事の一覧(/)と記事詳細(/articles/...)はホームに含める
  if (path === '/' || path === '/index' || under('/articles')) return 'home';
  return undefined;
}
