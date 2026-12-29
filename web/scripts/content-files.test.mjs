import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { listContentFiles } from './content-files.mjs';

let directory = '';
/** @param {string} name @param {string} [content] */
const write = (name, content = '') => {
  mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
  writeFileSync(path.join(directory, name), content);
};

beforeEach(() => { directory = mkdtempSync(path.join(tmpdir(), 'content-files-')); });
afterEach(() => rmSync(directory, { recursive: true, force: true }));

describe('listContentFiles', () => {
  it('直下とシリーズのファイルをファイル名順に返し、_series.mdは含めない', () => {
    write('2025-01-02.md');
    write('my-series/_series.md', '---\ntitle: 連載\ndescription: 説明\n---\n');
    write('my-series/2025-01-03.md');
    write('my-series/2025-01-01.md');

    const files = listContentFiles(directory);

    expect(files.map((file) => file.filename)).toEqual(['2025-01-01.md', '2025-01-02.md', '2025-01-03.md']);
    expect(files.map((file) => file.series?.slug)).toEqual(['my-series', undefined, 'my-series']);
    expect(files[0]?.series).toEqual({ slug: 'my-series', title: '連載', description: '説明' });
  });

  it('_series.mdが無いディレクトリはエラーにする', () => {
    write('my-series/2025-01-01.md');

    expect(() => listContentFiles(directory)).toThrow('_series.md');
  });

  it('_series.mdにtitleが無ければエラーにする', () => {
    write('my-series/_series.md', '---\ndescription: 説明\n---\n');

    expect(() => listContentFiles(directory)).toThrow('title');
  });

  it('シリーズの中のディレクトリはエラーにする', () => {
    write('my-series/_series.md', '---\ntitle: 連載\n---\n');
    write('my-series/nested/2025-01-01.md');

    expect(() => listContentFiles(directory)).toThrow('ディレクトリは作れません');
  });
});
