import { describe, expect, it } from 'vitest';
import { searchEntries } from './search';
import type { SearchEntry } from '$lib/types/search';

const entry = (id: string, title: string, text: string, type: SearchEntry['type'] = 'article'): SearchEntry => ({
  type,
  id,
  title,
  emoji: '📝',
  path: `${type}s/${id}`,
  text
});

const entries = [
  entry('a', 'Svelteの話', 'リアクティブな仕組み'),
  entry('b', '別の話題', 'svelte 5 のrunesについて'),
  entry('c', '書評', '読書について', 'review'),
  entry('d', 'AWS Emulatorを使ってみた', 'ローカルでAWSを再現する', 'slide')
];

const ids = (found: SearchEntry[]) => found.map((e) => e.id);

describe('searchEntries', () => {
  it('空の検索語や空白だけなら何も返さない', () => {
    expect(searchEntries(entries, '')).toEqual([]);
    expect(searchEntries(entries, '   ')).toEqual([]);
  });

  it('タイトルと本文を、大文字小文字を区別せず検索する', () => {
    expect(ids(searchEntries(entries, 'SVELTE'))).toEqual(['a', 'b']);
  });

  it('タイトルに含まれるものを先に並べる', () => {
    expect(ids(searchEntries([entries[1]!, entries[0]!], 'svelte'))).toEqual(['a', 'b']);
  });

  it('記事・レビュー・スライドのすべてを対象にする', () => {
    expect(ids(searchEntries(entries, '読書'))).toEqual(['c']);
    expect(ids(searchEntries(entries, 'aws'))).toEqual(['d']);
  });

  it('空白で区切った語は、すべて含むものだけを返す(AND)', () => {
    expect(ids(searchEntries(entries, 'svelte runes'))).toEqual(['b']);
    expect(searchEntries(entries, 'svelte aws')).toEqual([]);
  });

  it('全角・半角の違いを無視する', () => {
    expect(ids(searchEntries(entries, 'ＡＷＳ'))).toEqual(['d']);
  });

  it('同じ順位なら元の順序を保つ', () => {
    const same = [entry('x', '同じ', 'キーワード'), entry('y', '同じ', 'キーワード')];
    expect(ids(searchEntries(same, 'キーワード'))).toEqual(['x', 'y']);
  });
});
