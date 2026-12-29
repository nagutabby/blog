<script lang="ts">
  import { onMount } from 'svelte';
  import { debounce } from '$lib/debounce';
  import { floating } from '$lib/floating';
  import { emojiUrl } from '$lib/emoji';
  import { searchEntries, typeLabels } from '$lib/search';
  import { loadSearchIndex } from '$lib/search-index';
  import type { SearchEntry } from '$lib/types/search';

  // 入力が止まってから検索するまでの待ち時間(ミリ秒)
  const DEBOUNCE_MS = 250;
  // 候補として表示する最大件数。すべては /search で見られる
  const MAX_RESULTS = 8;

  // header: ヘッダーの左上に置き、親の幅いっぱいに広がる / sidebar: サイドバーのアイコン列に置き、アイコンの大きさのまま右の内容の上へ広げる
  let { debounceMs = DEBOUNCE_MS, placement = 'header' }: { debounceMs?: number; placement?: 'header' | 'sidebar' } = $props();
  const sidebar = $derived(placement === 'sidebar');

  let root = $state<HTMLDivElement>();
  let field = $state<HTMLInputElement>();
  let query = $state('');
  let results = $state<SearchEntry[]>([]);
  let total = $state(0);
  let searched = $state(false);
  let failed = $state(false);
  let open = $state(false);
  // 最初は検索アイコンだけ表示し、ホバー・フォーカス(クリック)・入力中・候補の表示中にだけ、欄を広げる
  let hovered = $state(false);
  let focused = $state(false);
  const expanded = $derived(hovered || focused || query !== '' || open);
  // 古い検索結果で新しい結果を上書きしないための通し番号
  let latest = 0;

  async function runSearch(text: string) {
    const keyword = text.trim();
    const current = ++latest;
    if (!keyword) {
      results = [];
      total = 0;
      searched = false;
      failed = false;
      return;
    }
    try {
      const entries = await loadSearchIndex();
      if (current !== latest) return;
      const found = searchEntries(entries, keyword);
      total = found.length;
      results = found.slice(0, MAX_RESULTS);
      failed = false;
    } catch {
      if (current !== latest) return;
      results = [];
      total = 0;
      failed = true;
    }
    searched = true;
    open = true;
  }

  const search = debounce(runSearch, debounceMs);

  function handleInput() {
    // 入力のたびに検索を予約し、入力が止まったら実行する
    search(query);
  }

  function handleFocus() {
    focused = true;
    // 初めてフォーカスしたときに、検索の対象一覧を先読みする
    loadSearchIndex().catch(() => {});
    if (searched) open = true;
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    search.cancel();
    const keyword = query.trim();
    if (keyword) window.location.href = `/search?q=${encodeURIComponent(keyword)}`;
  }

  function handleBlur() {
    focused = false;
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') open = false;
  }

  function handleWindowClick(event: MouseEvent) {
    if (root && !root.contains(event.target as Node)) open = false;
  }

  onMount(() => {
    // 検索結果のページでは、検索した語を入力欄に残す
    if (window.location.pathname.replace(/\/$/, '') === '/search') {
      query = new URLSearchParams(window.location.search).get('q') ?? '';
    }
    return () => search.cancel();
  });
</script>

<svelte:window onclick={handleWindowClick} />

<div
  class={[
    'relative',
    sidebar ? 'size-12' : ['mr-auto transition-[width] duration-200 ease-out', expanded ? 'w-full' : 'w-12']
  ]}
  data-expanded={expanded}
  role="presentation"
  onmouseenter={() => (hovered = true)}
  onmouseleave={() => (hovered = false)}
  bind:this={root}
>
  <form
    role="search"
    onsubmit={handleSubmit}
    class={sidebar ? ['absolute left-0 top-0 z-30 transition-[width] duration-200 ease-out', expanded ? 'w-80' : 'w-12'] : undefined}
  >
    <!-- アイコンをクリックすると、入力欄にフォーカスして開く(幅0の入力欄でも確実にフォーカスさせる) -->
    <label
      class={[
        'input flex items-center w-full cursor-pointer border-0 bg-base-100 transition-all',
        floating,
        // 閉じている間は、サイドバーの項目(Navigation.svelte)と同じ、影で浮かせた丸いアイコン
        expanded ? 'gap-2 rounded-xl' : 'gap-0 px-0 justify-center rounded-full'
      ]}
      onclick={() => field?.focus()}
    >
      <!-- 大きさと線の太さは、ほかのアイコン(Navigation.svelte)に揃える -->
      <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="0.6" stroke-linejoin="round" viewBox="0 0 16 16" aria-hidden="true" class="shrink-0">
        <path d="M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0" />
      </svg>
      <input
        type="search"
        class={['min-w-0 transition-opacity duration-200', expanded ? 'grow opacity-100' : 'w-0 opacity-0']}
        placeholder="記事・レビュー・スライドを検索"
        aria-label="記事・レビュー・スライドを検索"
        autocomplete="off"
        bind:value={query}
        bind:this={field}
        oninput={handleInput}
        onfocus={handleFocus}
        onblur={handleBlur}
        onkeydown={handleKeydown}
      />
    </label>
  </form>

  {#if open && searched}
    <ul class="menu bg-base-100 rounded-xl shadow-lg absolute left-0 mt-2 w-full min-w-72 max-h-96 overflow-y-auto flex-nowrap z-30" aria-label="検索結果">
      {#if failed}
        <li class="menu-disabled"><span>検索の準備に失敗しました。時間をおいて再度お試しください</span></li>
      {:else if results.length === 0}
        <li class="menu-disabled"><span>見つかりませんでした</span></li>
      {:else}
        {#each results as result (result.path)}
          <li>
            <a href={`/${result.path}`}>
              <img alt="" src={emojiUrl(result.emoji)} class="size-6 shrink-0" />
              <span class="truncate grow">{result.title}</span>
              <span class="badge badge-outline badge-sm shrink-0">{typeLabels[result.type]}</span>
            </a>
          </li>
        {/each}
        {#if total > results.length}
          <li>
            <a href={`/search?q=${encodeURIComponent(query.trim())}`} class="text-secondary">すべての結果({total}件)を見る</a>
          </li>
        {/if}
      {/if}
    </ul>
  {/if}
</div>
