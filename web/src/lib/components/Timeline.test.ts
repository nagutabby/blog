import { render, cleanup, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Timeline from './Timeline.svelte';

const account = {
  username: 'u', acct: 'u', display_name: 'U', url: 'https://mastodon.social/@u',
  avatar: 'https://mastodon.social/a.png', avatar_static: 'https://mastodon.social/a.png', emojis: []
};
const post = {
  id: '1', created_at: '2026-01-01T00:00:00.000Z', url: 'https://mastodon.social/@u/1', uri: 'https://mastodon.social/@u/1',
  content: '<p>本文</p>', spoiler_text: '', sensitive: false, visibility: 'public', language: 'ja', reblog: null,
  in_reply_to_id: null, account, emojis: [], media_attachments: [], mentions: [], tags: [], poll: null, card: null,
  replies_count: 0, reblogs_count: 0, favourites_count: 0
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Timeline', () => {
  // ライブラリのオプション名が変わると、型エラーにならないまま英語のボタンが表示される
  it('Mastodonタイムラインのフッターにボタンを表示しない', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([post]), { headers: { 'Content-Type': 'application/json' } })));

    const { container } = render(Timeline);

    await waitFor(() => expect(container.textContent).toContain('本文'));
    expect(container.querySelectorAll('.mt-footer a, .mt-footer button')).toHaveLength(0);
  });
});
