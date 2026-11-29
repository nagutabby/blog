<script lang="ts">
  import { emojiUrl } from "$lib/emoji";

  // 絵文字(Unicode文字)を、Fluent Emoji FlatのSVGで正方形の枠に表示する(OSのフォントは使わない)。
  type Props = {
    emoji?: string | undefined;
    size: "card" | "header";
    class?: string;
    style?: string | undefined;
    eager?: boolean;
  };
  const { emoji, size, class: className = "", style, eager = false }: Props = $props();

  const box = $derived(size === "card" ? "size-20 sm:size-24" : "size-28 sm:size-36");
</script>

{#if emoji}
  <img
    alt=""
    src={emojiUrl(emoji)}
    loading={eager ? undefined : "lazy"}
    fetchpriority={eager ? "high" : undefined}
    class="{box} {className} object-contain"
    {style}
  />
{/if}
