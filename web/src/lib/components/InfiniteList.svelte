<script lang="ts">
  import { onMount } from "svelte";
  import Card from "$lib/components/Card.svelte";
  import type { ListItem } from "$lib/types/list";

  // ページ送りの代わりに、下へスクロールして末尾が近づくと、次の batchSize 件を追加で表示する。
  type Props = {
    items: ListItem[];
    /** 一度に表示する(追加する)件数 */
    batchSize?: number;
    /** items が空のときに表示する文 */
    emptyMessage?: string;
  };
  const { items, batchSize = 10, emptyMessage = "" }: Props = $props();

  let visible = $state(batchSize);
  let sentinel = $state<HTMLElement>();

  const shown = $derived(items.slice(0, visible));
  const hasMore = $derived(visible < items.length);

  // 一覧の中身が変わったとき(検索語の変更など)は、先頭から表示し直す
  $effect(() => {
    items;
    visible = batchSize;
  });

  // IntersectionObserver が無い環境では、追加の読み込みを待たず、すべて表示する
  onMount(() => {
    if (typeof IntersectionObserver === "undefined") visible = items.length;
  });

  // 末尾の目印が画面の近くに来たら、次の分を表示する。
  // 表示件数が変わるたびに監視し直す: 追加しても目印がまだ画面内にある場合に、続けて追加するため
  $effect(() => {
    // hasMore は「続きがあるか」だけで、件数が変わっても値が変わらない。件数の変化でも実行し直すため、visible を読む
    void visible;
    if (!sentinel || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          visible = Math.min(visible + batchSize, items.length);
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  });
</script>

<div class="w-full">
  {#if items.length === 0}
    {#if emptyMessage}<p class="text-gray-600">{emptyMessage}</p>{/if}
  {:else}
    <div class="grid grid-cols-1 gap-5 w-full h-fit">
      {#each shown as item (item.path)}
        <Card
          id={item.id}
          url={item.path}
          emoji={item.emoji}
          title={item.title}
          publishedAt={item.publishedAt ? new Date(item.publishedAt) : undefined}
        />
      {/each}
    </div>
    {#if hasMore}
      <div bind:this={sentinel} class="flex justify-center py-8" role="status" aria-label="読み込み中">
        <span class="loading loading-dots loading-md"></span>
      </div>
    {/if}
  {/if}
</div>
