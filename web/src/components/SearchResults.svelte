<script lang="ts">
  import { onMount } from 'svelte';
  import InfiniteList from '$lib/components/InfiniteList.svelte';
  import { searchEntries } from '$lib/search';
  import { loadSearchIndex } from '$lib/search-index';
  import type { SearchEntry } from '$lib/types/search';

  let locationSearch = $state('');
  let entries = $state<SearchEntry[] | undefined>();
  let failed = $state(false);

  onMount(() => {
    const sync = () => { locationSearch = window.location.search; };
    sync();
    window.addEventListener('popstate', sync);
    document.addEventListener('astro:page-load', sync);
    loadSearchIndex().then((loaded) => { entries = loaded; }, () => { failed = true; });
    return () => {
      window.removeEventListener('popstate', sync);
      document.removeEventListener('astro:page-load', sync);
    };
  });

  const query = $derived(new URLSearchParams(locationSearch).get('q') ?? '');
  // 検索語が無いときは、記事・レビュー・スライドのすべてを新しい順に並べる。下へスクロールすると、順に追加で表示される
  const filtered = $derived(!entries ? [] : query.trim() ? searchEntries(entries, query) : entries);
  $effect(() => {
    if (typeof document === 'undefined') return;
    const title = query ? `「${query}」の検索結果` : '検索';
    const description = query
      ? `「${query}」を含む記事・レビュー・スライドの検索結果を表示しています`
      : '記事・レビュー・スライドを検索できます';
    document.title = `${title} - nagutabbyの考え事`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', `${title} - nagutabbyの考え事`);
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', `${title} - nagutabbyの考え事`);
  });
</script>

<div class="w-full">
  {#if failed}
    <p class="text-gray-600">検索の準備に失敗しました。時間をおいて再度お試しください</p>
  {:else if !entries}
    <div class="flex justify-center"><span class="loading loading-spinner loading-lg"></span></div>
  {:else}
    <InfiniteList items={filtered} emptyMessage={`「${query}」に一致する記事・レビュー・スライドはありません`} />
  {/if}
</div>
