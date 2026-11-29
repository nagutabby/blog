<script lang="ts">
  import { floatingCircle } from '$lib/floating';
  import SearchBox from '$lib/components/SearchBox.svelte';
  import { navSection, type NavSection } from '$lib/navigation';

  type Props = {
    currentPath?: string;
    /** sidebar: 左のサイドバー(lg以上) / bar: 画面下にsticky表示するバー(lg未満) */
    variant?: 'sidebar' | 'bar';
  };
  const { currentPath = '/', variant = 'sidebar' }: Props = $props();
  const current = $derived(navSection(currentPath));

  // アイコンは Bootstrap Icons (https://icons.getbootstrap.com/) の house / easel / book
  // 丸いアイコンのデザイン(サイドバー・画面下のバー・検索アイコン SearchBox.svelte で共通): 影で浮かせる
  const circle = floatingCircle;
  const circleColor = (active: boolean) => (active ? 'bg-secondary text-secondary-content' : 'bg-base-100');

  const items: { section: NavSection; href: string; label: string; icon: string }[] = [
    { section: 'home', href: '/', label: 'ホーム', icon: 'M8.707 1.5a1 1 0 0 0-1.414 0L.646 8.146a.5.5 0 0 0 .708.708L2 8.207V13.5A1.5 1.5 0 0 0 3.5 15h9a1.5 1.5 0 0 0 1.5-1.5V8.207l.646.647a.5.5 0 0 0 .708-.708L13 5.793V2.5a.5.5 0 0 0-.5-.5h-1a.5.5 0 0 0-.5.5v1.293zM13 7.207V13.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V7.207l5-5z' },
    { section: 'slides', href: '/slides', label: 'スライド', icon: 'M8 0a.5.5 0 0 1 .473.337L9.046 2H14a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-1.85l1.323 3.837a.5.5 0 1 1-.946.326L11.092 11H8.5v3a.5.5 0 0 1-1 0v-3H4.908l-1.435 4.163a.5.5 0 1 1-.946-.326L3.85 11H2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h4.954L7.527.337A.5.5 0 0 1 8 0M2 3v7h12V3z' },
    { section: 'reviews', href: '/reviews', label: 'レビュー', icon: 'M1 2.828c.885-.37 2.154-.769 3.388-.893 1.33-.134 2.458.063 3.112.752v9.746c-.935-.53-2.12-.603-3.213-.493-1.18.12-2.37.461-3.287.811zm7.5-.141c.654-.689 1.782-.886 3.112-.752 1.234.124 2.503.523 3.388.893v9.923c-.918-.35-2.107-.692-3.287-.81-1.094-.111-2.278-.039-3.213.492zM8 1.783C7.015.936 5.587.81 4.287.94c-1.514.153-3.042.672-3.994 1.105A.5.5 0 0 0 0 2.5v11a.5.5 0 0 0 .707.455c.882-.4 2.303-.881 3.68-1.02 1.409-.142 2.59.087 3.223.877a.5.5 0 0 0 .78 0c.633-.79 1.814-1.019 3.222-.877 1.378.139 2.8.62 3.681 1.02A.5.5 0 0 0 16 13.5v-11a.5.5 0 0 0-.293-.455c-.952-.433-2.48-.952-3.994-1.105C10.413.809 8.985.936 8 1.783' }
  ];
</script>

{#snippet icon(path: string)}
  <!-- 塗りのパスに同色のstrokeを足して線を太くしている(stroke-widthで調整) -->
  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor" stroke="currentColor" stroke-width="0.6" stroke-linejoin="round" viewBox="0 0 16 16" aria-hidden="true"><path d={path} /></svg>
{/snippet}

{#if variant === 'bar'}
  <!--
    狭い画面(lg未満)では、サイドバーの代わりに、画面下にsticky表示するdock(daisyUI)を使う。
    dockは既定でfixedなので、stickyに上書きして、フッターの下の通常の位置から画面下に貼り付かせる(内容に重ならない)。
    サイドバーと同じく、文字は表示せず、影で浮かせた丸いアイコンだけにする(名前はaria-labelで伝える)。
    バーの背景は、ぼかした半透明(backdrop-blur)にして、スクロールで下を通る内容と、アイコンを区別できるようにする。
    ページ遷移(ClientRouterのview transition)の間、バーをページ全体のクロスフェードから切り離す
    (view-transition-name)。切り離さないと、フェードの途中でバーが透けて、下のページの内容が一瞬見える。
  -->
  <nav
    aria-label="メインメニュー"
    class="dock sticky bottom-0 z-20 border-t-0 bg-base-300/60 backdrop-blur-md lg:hidden"
    style="view-transition-name: main-nav-bar;"
  >
    {#each items as item (item.href)}
      <!-- dockの項目の既定(下の余白・下線の印・幅の伸縮)を打ち消して、丸いアイコンにする -->
      <a
        href={item.href}
        class={[circle, circleColor(current === item.section), 'mb-0 h-12 flex-none after:hidden']}
        aria-current={current === item.section ? 'page' : undefined}
        aria-label={item.label}
      >
        {@render icon(item.icon)}
      </a>
    {/each}
  </nav>
{:else}
  <!--
    PC表示のサイドバー。背景はページと同じbase-300にし、各項目は影で浮かせた丸いアイコンにする
    (検索アイコン SearchBox.svelte も同じデザイン)。
    先頭の丸の上端(pt)を、ヘッダーの絵文字の上端(7.5rem)に揃える。
  -->
  <nav aria-label="メインメニュー" class="bg-base-300 relative min-h-full w-16 px-2 pb-2 pt-[7.5rem]" style="view-transition-name: main-nav;">
    <!-- 検索アイコンは、ほかのアイコンと区別するため、列の上(ヘッダーの絵文字より上)に離して置く。開くと右の内容の上へ広がる -->
    <div class="absolute inset-x-0 top-4 flex justify-center">
      <SearchBox placement="sidebar" />
    </div>
    <ul class="flex flex-col items-center gap-6">
      {#each items as item (item.href)}
        <li>
          <a
            href={item.href}
            class={['tooltip tooltip-right', circle, circleColor(current === item.section)]}
            aria-current={current === item.section ? 'page' : undefined}
            data-tip={item.label}
            aria-label={item.label}
          >
            {@render icon(item.icon)}
          </a>
        </li>
      {/each}
    </ul>
  </nav>
{/if}
