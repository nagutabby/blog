<script lang="ts">
  import Icon from "$lib/components/Icon.svelte";
  import { floating, floatingHover } from "$lib/floating";
  import Date from "$lib/components/Date.svelte";

  type Props = {
    id: string;
    url: string;
    emoji?: string | undefined;
    title: string;
    publishedAt?: globalThis.Date | undefined;
  };
  const { id, url, emoji, title, publishedAt }: Props = $props();
</script>

<a href="/{url}" class="flex h-full w-full">
  <article class="card card-side bg-base-100 overflow-hidden items-center gap-x-4 p-4 w-full {floating} {floatingHover}">
    <figure class="shrink-0">
      <Icon {emoji} size="card" style="view-transition-name: article-img-{id};" />
    </figure>
    <div class="flex flex-col gap-y-1 min-w-0">
      {#if publishedAt}
        <div class="text-sm opacity-70"><Date {publishedAt} /></div>
      {/if}
      <h2
        class="card-title text-lg sm:text-xl text-white inline-block w-fit"
        style="view-transition-name: article-title-{id};"
      >
        {title}
      </h2>
    </div>
  </article>
</a>

