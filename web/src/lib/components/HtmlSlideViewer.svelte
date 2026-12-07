<script lang="ts">
  // 1920x1080pxのスライドHTMLをiframeで読み込み、1枚ずつ表示する。
  // 同一オリジンなので、読み込み後に contentDocument の .slide を操作して表示中の1枚だけを見せる。
  const SLIDE_W = 1920;
  const SLIDE_H = 1080;

  let {
    url,
    interactive = true
  }: { url: string; interactive?: boolean } = $props();

  let iframe = $state<HTMLIFrameElement>();
  let stage = $state<HTMLDivElement>();
  let stageW = $state(0);
  let stageH = $state(0);
  let pageNum = $state(1);
  let totalPages = $state(0);
  let isFullscreen = $state(false);
  const isFullscreenSupported = typeof document !== 'undefined' && !!document.fullscreenEnabled;

  const scale = $derived(stageW && stageH ? Math.min(stageW / SLIDE_W, stageH / SLIDE_H) : 0);

  function slides(): HTMLElement[] {
    const doc = iframe?.contentDocument;
    return doc ? Array.from(doc.querySelectorAll<HTMLElement>('.slide')) : [];
  }

  function onLoad() {
    const doc = iframe?.contentDocument;
    if (!doc) return;
    const style = doc.createElement('style');
    style.textContent = `
      html, body { overflow: hidden; background: transparent !important; }
      .deck { display: block !important; padding: 0 !important; gap: 0 !important; }
      .slide { box-shadow: none !important; }
      .slide:not([data-current]) { display: none !important; }
    `;
    doc.head.appendChild(style);
    // iframe にフォーカスがあるとキーイベントは親の window に届かないため、iframe 内でも拾う
    doc.addEventListener('keydown', handleKey);
    totalPages = slides().length;
    showPage();
  }

  function showPage() {
    slides().forEach((el, i) => {
      if (i + 1 === pageNum) el.setAttribute('data-current', '');
      else el.removeAttribute('data-current');
    });
  }

  $effect(() => {
    pageNum;
    showPage();
  });

  function nextPage() {
    if (pageNum < totalPages) pageNum++;
  }

  function prevPage() {
    if (pageNum > 1) pageNum--;
  }

  function handleKey(event: KeyboardEvent) {
    if (!interactive) return;
    if (event.key === 'ArrowRight') nextPage();
    else if (event.key === 'ArrowLeft') prevPage();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else stage?.parentElement?.requestFullscreen();
  }

  function onFullscreenChange() {
    isFullscreen = !!document.fullscreenElement;
  }
</script>

<svelte:window onkeydown={handleKey} />
<svelte:document onfullscreenchange={onFullscreenChange} />

<div class="flex flex-col items-center gap-y-6 w-full">
  <div
    class="group relative w-full bg-black overflow-hidden {isFullscreen
      ? 'h-screen flex items-center justify-center'
      : ''}"
  >
    <div
      bind:this={stage}
      bind:clientWidth={stageW}
      bind:clientHeight={stageH}
      class="relative {isFullscreen ? 'w-full h-full' : 'w-full aspect-video'}"
    >
      <iframe
        bind:this={iframe}
        src={url}
        title="スライド"
        onload={onLoad}
        tabindex="-1"
        scrolling="no"
        class="absolute border-0 {interactive ? '' : 'pointer-events-none'}"
        style="width:{SLIDE_W}px;height:{SLIDE_H}px;transform-origin:top left;transform:scale({scale});left:{(stageW -
          SLIDE_W * scale) /
          2}px;top:{(stageH - SLIDE_H * scale) / 2}px;visibility:{scale ? 'visible' : 'hidden'}"
      ></iframe>
    </div>
    {#if interactive && isFullscreenSupported}
      <button
        onclick={toggleFullscreen}
        class="absolute bottom-4 right-4 p-3 bg-black/40 hover:bg-black/60 text-white rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        aria-label={isFullscreen ? '全画面表示を終了' : '全画面表示'}
      >
        {#if isFullscreen}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            fill="currentColor"
            class="bi bi-fullscreen-exit"
            viewBox="0 0 16 16"
          >
            <path
              d="M5.5 0a.5.5 0 0 1 .5.5v4A1.5 1.5 0 0 1 4.5 6h-4a.5.5 0 0 1 0-1h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 1 .5-.5m5 0a.5.5 0 0 1 .5.5v4a.5.5 0 0 0 .5.5h4a.5.5 0 0 1 0 1h-4A1.5 1.5 0 0 1 10 4.5v-4a.5.5 0 0 1 .5-.5M0 10.5a.5.5 0 0 1 .5-.5h4A1.5 1.5 0 0 1 6 11.5v4a.5.5 0 0 1-1 0v-4a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 1-.5-.5m10 1a1.5 1.5 0 0 1 1.5-1.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 0-.5.5v4a.5.5 0 0 1-1 0z"
            />
          </svg>
        {:else}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            fill="currentColor"
            class="bi bi-arrows-fullscreen"
            viewBox="0 0 16 16"
          >
            <path
              fill-rule="evenodd"
              d="M5.828 10.172a.5.5 0 0 0-.707 0l-4.096 4.096V11.5a.5.5 0 0 0-1 0v3.975a.5.5 0 0 0 .5.5H4.5a.5.5 0 0 0 0-1H1.732l4.096-4.096a.5.5 0 0 0 0-.707m4.344 0a.5.5 0 0 1 .707 0l4.096 4.096V11.5a.5.5 0 1 1 1 0v3.975a.5.5 0 0 1-.5.5H11.5a.5.5 0 0 1 0-1h2.768l-4.096-4.096a.5.5 0 0 1 0-.707m0-4.344a.5.5 0 0 0 .707 0l4.096-4.096V4.5a.5.5 0 1 0 1 0V.525a.5.5 0 0 0-.5-.5H11.5a.5.5 0 0 0 0 1h2.768l-4.096 4.096a.5.5 0 0 0 0 .707m-4.344 0a.5.5 0 0 1-.707 0L1.025 1.732V4.5a.5.5 0 0 1-1 0V.525a.5.5 0 0 1 .5-.5H4.5a.5.5 0 0 1 0 1H1.732l4.096 4.096a.5.5 0 0 1 0 .707"
            />
          </svg>
        {/if}
      </button>
    {/if}
  </div>

  {#if interactive}
    <div class="flex items-center gap-4 w-full justify-center">
      <button
        onclick={prevPage}
        disabled={pageNum <= 1}
        class="btn btn-neutral w-[30%] md:w-[15%]"
        aria-label="前のページに戻る">←</button
      >
      <span class="text-lg">{pageNum} / {totalPages}</span>
      <button
        onclick={nextPage}
        disabled={pageNum >= totalPages}
        class="btn btn-neutral w-[30%] md:w-[15%]"
        aria-label="次のページに進む">→</button
      >
    </div>
  {/if}
</div>
