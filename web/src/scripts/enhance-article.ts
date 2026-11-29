import { observeHeadings } from './toc-highlight';

type CodeToHtml = typeof import('shiki')['codeToHtml'];

// shikiは、コードのハイライトにだけ必要。静的importにすると、読み込みに失敗したとき(開発サーバーの
// 依存関係キャッシュが古い 504 など)にモジュール全体が動かず、目次まで作られなくなる。
// そのため動的importにし、失敗してもハイライトを諦めるだけにする。
let highlighter: Promise<CodeToHtml | undefined> | undefined;
function loadHighlighter(): Promise<CodeToHtml | undefined> {
  highlighter ??= import('shiki')
    .then((module) => module.codeToHtml)
    .catch((error) => {
      console.error('Failed to load the syntax highlighter:', error);
      return undefined;
    });
  return highlighter;
}

const languages = new Set([
  'python', 'ruby', 'bash', 'html', 'xml', 'css', 'javascript', 'typescript',
  'json', 'dockerfile', 'yaml', 'java', 'tsx'
]);

// ページを移動(ClientRouter)して再実行するとき、前のページの監視をやめるための関数
let stopHighlight: () => void = () => {};

/** 目次で、見出し(id)の項目だけを強調する。目次の枠が長いときは、その項目が見えるようにスクロールする */
function highlight(toc: HTMLElement, id: string | undefined) {
  for (const link of toc.querySelectorAll<HTMLAnchorElement>('a.active')) {
    link.classList.remove('active');
    link.removeAttribute('aria-current');
  }
  if (!id) return;
  const link = toc.querySelector<HTMLAnchorElement>(`a[href="#${CSS.escape(id)}"]`);
  if (!link) return;
  link.classList.add('active');
  link.setAttribute('aria-current', 'location');
  // 目次の枠の中だけをスクロールする(scrollIntoView だと、ページ全体もスクロールしてしまう)
  const top = link.offsetTop - toc.offsetTop;
  if (top < toc.scrollTop) toc.scrollTop = top;
  else if (top + link.offsetHeight > toc.scrollTop + toc.clientHeight) toc.scrollTop = top + link.offsetHeight - toc.clientHeight;
}

async function enhanceArticle() {
  const content = document.getElementById('content');
  const toc = document.querySelector<HTMLElement>('.toc');
  if (!content || !toc) return;

  // 前の監視をやめる(見出しが無いページや、ページを移動して再実行したときのため)
  stopHighlight();
  stopHighlight = () => {};
  toc.replaceChildren();
  const headings = Array.from(content.querySelectorAll<HTMLElement>('h1, h2, h3'));
  if (headings.length) {
    const list = document.createElement('ul');
    list.className = 'article-toc';
    for (const heading of headings) {
      if (!heading.id) continue;
      const item = document.createElement('li');
      item.style.marginInlineStart = `${(Number(heading.tagName.slice(1)) - 1) * 0.75}rem`;
      const link = document.createElement('a');
      link.href = `#${heading.id}`;
      link.className = 'link !link-secondary';
      link.textContent = heading.textContent ?? '';
      item.appendChild(link);
      list.appendChild(item);
    }
    toc.appendChild(list);

    // ビューポートの位置に応じて、いま読んでいる節の目次を強調する(IntersectionObserver)
    const linked = headings.filter((heading) => heading.id);
    // 本文の各ブロックも監視する: 見出しが領域を飛び越えたときも、通知を受けて、強調を更新するため
    stopHighlight = observeHeadings(linked, (_index, heading) => highlight(toc, heading?.id), Array.from(content.children));
  }

  for (const code of content.querySelectorAll<HTMLElement>('pre code')) {
    const match = code.className.match(/language-(\w+)/);
    const language = match?.[1] ?? 'text';
    const codeToHtml = match && languages.has(language) ? await loadHighlighter() : undefined;
    if (match && codeToHtml) {
      try {
        const highlighted = await codeToHtml(code.textContent ?? '', {
          lang: language,
          theme: 'dracula'
        });
        const temporary = document.createElement('div');
        temporary.innerHTML = highlighted;
        const result = temporary.querySelector('pre code');
        if (result) {
          code.innerHTML = result.innerHTML;
          code.parentElement?.classList.add('shiki');
        }
      } catch (error) {
        console.error(`Failed to highlight ${language} code:`, error);
      }
    }

    const pre = code.closest('pre');
    if (!pre || pre.parentElement?.classList.contains('code-wrapper')) continue;
    const wrapper = document.createElement('div');
    wrapper.className = 'code-wrapper';
    pre.parentElement?.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.setAttribute('aria-label', 'コードをコピー');
    button.textContent = '⧉';
    button.addEventListener('click', async () => {
      await navigator.clipboard.writeText(code.textContent ?? '');
      button.textContent = '✓';
      window.setTimeout(() => { button.textContent = '⧉'; }, 3000);
    });
    wrapper.appendChild(button);
  }
}

document.addEventListener('astro:page-load', () => { void enhanceArticle(); });
void enhanceArticle();

// 型の検査(とテスト)でモジュールとして扱わせる。実行時の動作には影響しない
export {};
