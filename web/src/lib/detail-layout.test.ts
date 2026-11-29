import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { detailLayout } from './detail-layout';

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), 'utf8');
const pages = ['src/pages/articles/[name].astro', 'src/pages/reviews/[name].astro'];

describe('詳細ページの本文と目次のグループ', () => {
  it('本文と目次を、1つの2カラムのグリッドにまとめ、下の余白を共通にする', () => {
    const classes = detailLayout.group.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['lg:grid', 'lg:grid-cols-[63%_33%]', 'mb-10']));
    // 狭い画面では、目次が本文の上
    expect(classes).toContain('flex-col-reverse');
  });

  it('上の余白を、以前(py-10 の 2.5rem)より大きくする', () => {
    const classes = detailLayout.main.split(' ');
    expect(classes).toContain('pt-16'); // 4rem
    expect(classes).not.toContain('py-10');
    // 下は以前と同じ(pb-10)
    expect(classes).toContain('pb-10');
  });

  it('目次は、本文を読み進める間、画面の上についてくる(sticky)', () => {
    expect(detailLayout.toc.split(' ')).toEqual(expect.arrayContaining(['lg:sticky', 'lg:top-6', 'lg:self-start']));
  });

  it.each(pages)('%s は、本文と目次を、このグループの中に入れる', (page) => {
    const source = read(page);
    expect(source).toContain("import { detailLayout } from '$lib/detail-layout';");
    expect(source).toContain('<main class={detailLayout.main}>');
    expect(source).toContain('<div class={detailLayout.group}>');
    expect(source).toContain('<div class={detailLayout.body} id="content">');
    expect(source).toContain('<aside class={detailLayout.toc}>');
    // グループの外側に、以前の直書きのレイアウトを残さない
    expect(source).not.toContain('lg:w-[63%]');
    expect(source).not.toContain('lg:w-[33%]');
  });

  it.each(pages)('%s では、タイトルはグループの外(上)にあり、本文と目次はグループの子', (page) => {
    const source = read(page);
    const title = source.indexOf('<DetailTitle');
    const group = source.indexOf('<div class={detailLayout.group}>');
    const body = source.indexOf('id="content"');
    const aside = source.indexOf('<aside');
    expect(title).toBeGreaterThan(-1);
    expect(title).toBeLessThan(group);
    expect(group).toBeLessThan(body);
    expect(body).toBeLessThan(aside);
  });
});
