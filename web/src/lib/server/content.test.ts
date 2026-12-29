import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// content.ts reads CONTENT_DIR once at module load, so the fixture
// directory must exist and the env var must be set *before* the dynamic
// import below runs (a top-level `beforeAll` would run too late).
const contentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'content-test-'));
process.env.CONTENT_DIR = contentDir;

const writeArticle = (
  filename: string,
  frontmatter: Record<string, unknown>,
  body: string
) => {
  const yaml = Object.entries(frontmatter)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
  fs.writeFileSync(path.join(contentDir, 'articles', filename), `---\n${yaml}\n---\n${body}`);
};

const writeReview = (
  filename: string,
  frontmatter: Record<string, unknown>,
  body: string
) => {
  const yaml = Object.entries(frontmatter)
    .map(([key, value]) => `${key}: ${value}`)
    .join('\n');
  fs.writeFileSync(path.join(contentDir, 'reviews', filename), `---\n${yaml}\n---\n${body}`);
};

fs.mkdirSync(path.join(contentDir, 'articles'), { recursive: true });
fs.mkdirSync(path.join(contentDir, 'reviews'), { recursive: true });

writeArticle(
  '2025-06-15.md',
  { id: 'my-article', title: 'タイトル', emoji: '📝', is_draft: false },
  '# 見出し'
);
writeReview(
  '2025-03-01.md',
  {
    id: 'my-review',
    title: '本のタイトル',
    description: 'あらすじ',
    jp_e_code: '"1234567890123"',
    emoji: '📚',
    rating: 5,
    is_draft: false
  },
  '## 概要'
);
writeArticle(
  '2025-06-16.md',
  { id: 'draft-article', title: '下書き', emoji: '🚧', is_draft: true },
  '# 下書き本文'
);
writeArticle(
  '2025-06-17.md',
  { id: 'missing-is-draft', title: 'is_draft未指定', emoji: '❓' },
  '# 本文'
);

afterAll(() => {
  fs.rmSync(contentDir, { recursive: true, force: true });
});

const { getSeries, getAdjacentPosts, getAllRawData, getAllHTMLData, getHTMLData } = await import('./content');

describe('getAllRawData', () => {
  it('記事一覧をArticle型にマッピングする', async () => {
    const result = await getAllRawData('articles');

    expect(result).toEqual([
      {
        id: 'my-article',
        body: '# 見出し',
        title: 'タイトル',
        emoji: '📝',
        publishedAt: new Date('2025-06-15')
      }
    ]);
  });

  it('is_draftがtrue、または未指定の記事は一覧から除外する', async () => {
    const result = await getAllRawData('articles');

    expect(result.map((a) => a.id)).toEqual(['my-article']);
  });

  it('レビュー一覧をReview型にマッピングする', async () => {
    const result = await getAllRawData('reviews');

    expect(result).toEqual([
      {
        id: 'my-review',
        body: '## 概要',
        title: '本のタイトル',
        description: 'あらすじ',
        jp_e_code: '1234567890123',
        emoji: '📚',
        rating: 5,
        publishedAt: new Date('2025-03-01')
      }
    ]);
  });
});

describe('getAllHTMLData', () => {
  it('キャッシュされた生データを変更せず、検索用のMarkdownを保持する', async () => {
    const raw = await getAllRawData('articles');
    const originalBody = raw[0]!.body;

    const html = await getAllHTMLData('articles');

    expect(html[0]!.body).toContain('<h1');
    expect((await getAllRawData('articles'))[0]!.body).toBe(originalBody);
  });

  it('bodyをMarkdownからHTMLへ変換する', async () => {
    const [result] = await getAllHTMLData('articles');

    expect(result!.body).toContain('<h1');
  });
});

describe('getAdjacentPosts', () => {
  // ファイル名順(-10, -2, 番号なし)とは違う順になることを確かめる
  const files = {
    '2025-02-01.md': { id: 'first', is_draft: false },
    '2025-02-01-2.md': { id: 'second', is_draft: false },
    '2025-02-01-10.md': { id: 'third', is_draft: false },
    '2025-02-02.md': { id: 'draft-review', is_draft: true },
    '2025-02-03.md': { id: 'fourth', is_draft: false }
  };

  beforeAll(() => {
    for (const [filename, frontmatter] of Object.entries(files)) {
      writeReview(filename, { title: frontmatter.id, emoji: '📚', ...frontmatter }, '');
    }
  });
  afterAll(() => {
    for (const filename of Object.keys(files)) fs.rmSync(path.join(contentDir, 'reviews', filename));
  });

  const ids = (id: string) => {
    const { prev, next } = getAdjacentPosts(id, 'reviews');
    return [prev?.id, next?.id];
  };

  it('投稿日の順で前後を返し、同じ日は連番の順にする', () => {
    expect(ids('second')).toEqual(['first', 'third']);
    expect(getAdjacentPosts('second', 'reviews').prev).toEqual({ id: 'first', title: 'first', emoji: '📚' });
  });

  it('下書きは飛ばす', () => {
    expect(ids('third')).toEqual(['second', 'fourth']);
  });

  it('最初の投稿に前は無く、最新の投稿に次は無い', () => {
    expect(ids('first')).toEqual([undefined, 'second']);
    expect(ids('my-review')).toEqual(['fourth', undefined]);
  });

  it('公開していないidには何も返さない', () => {
    expect(ids('draft-review')).toEqual([undefined, undefined]);
  });
});

describe('getSeries', () => {
  const directory = path.join(contentDir, 'reviews', 'my-series');

  beforeAll(() => {
    fs.mkdirSync(directory);
    fs.writeFileSync(path.join(directory, '_series.md'), '---\ntitle: 連載\n---\n');
    writeReview('my-series/2025-02-10.md', { id: 'part-2', title: '第2回', emoji: '📚', is_draft: false }, '');
    writeReview('my-series/2025-02-05.md', { id: 'part-1', title: '第1回', emoji: '📚', is_draft: false }, '');
    writeReview('my-series/2025-02-20.md', { id: 'part-3', title: '第3回', emoji: '📚', is_draft: true }, '');
  });
  afterAll(() => fs.rmSync(directory, { recursive: true, force: true }));

  it('同じディレクトリの公開している投稿を古い順に返す', () => {
    const series = getSeries('part-2', 'reviews');

    expect(series?.title).toBe('連載');
    expect(series?.posts.map((post) => post.id)).toEqual(['part-1', 'part-2']);
  });

  it('シリーズの投稿も、単独の投稿と同じように取得できる', async () => {
    await expect(getHTMLData('part-1', 'reviews')).resolves.toMatchObject({
      title: '第1回',
      publishedAt: new Date('2025-02-05')
    });
    expect(getAdjacentPosts('part-2', 'reviews').next?.id).toBe('my-review');
  });

  it('直下の投稿と下書きにはシリーズを返さない', () => {
    expect(getSeries('my-review', 'reviews')).toBeUndefined();
    expect(getSeries('part-3', 'reviews')).toBeUndefined();
  });
});

describe('getHTMLData', () => {
  it('記事をHTML変換済みのArticleとして返す', async () => {
    const result = await getHTMLData('my-article', 'articles');

    expect(result.title).toBe('タイトル');
    expect(result.body).toContain('<h1');
  });

  it('存在しない記事は404を投げる', async () => {
    await expect(getHTMLData('missing', 'articles')).rejects.toMatchObject({ status: 404 });
  });

  it('is_draftがtrueの記事は404を投げる', async () => {
    await expect(getHTMLData('draft-article', 'articles')).rejects.toMatchObject({ status: 404 });
  });

  it('is_draft未指定の記事は404を投げる(デフォルトtrue)', async () => {
    await expect(getHTMLData('missing-is-draft', 'articles')).rejects.toMatchObject({
      status: 404
    });
  });

  it('frontmatterが壊れている記事は500を投げる', async () => {
    fs.writeFileSync(
      path.join(contentDir, 'articles', '2025-01-01.md'),
      '---\ntitle: ["unterminated\n---\nbody'
    );

    await expect(getHTMLData('broken', 'articles')).rejects.toMatchObject({ status: 500 });
  });
});
