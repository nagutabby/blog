import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/svelte';
import HtmlSlideViewer from './HtmlSlideViewer.svelte';

// jsdom には ResizeObserver がなく、bind:clientWidth が使うためスタブする
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);

function renderViewer(interactive = true) {
  const { container } = render(HtmlSlideViewer, { url: 'about:blank', interactive });
  const iframe = container.querySelector('iframe')!;
  const doc = iframe.contentDocument!;
  doc.body.innerHTML = '<div class="slide"></div><div class="slide"></div><div class="slide"></div>';
  fireEvent.load(iframe);
  return { doc };
}

const pageText = () => screen.getByText(/^\d+ \/ \d+$/).textContent;

describe('HtmlSlideViewer のキー操作', () => {
  afterEach(cleanup);

  it('親ページで矢印キーを押すとページが切り替わる', async () => {
    renderViewer();
    expect(await screen.findByText('1 / 3')).toBeTruthy();

    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(pageText()).toBe('2 / 3');
    await fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(pageText()).toBe('1 / 3');
  });

  it('iframe 内にフォーカスがあっても矢印キーでページが切り替わる', async () => {
    const { doc } = renderViewer();
    expect(await screen.findByText('1 / 3')).toBeTruthy();

    await fireEvent.keyDown(doc, { key: 'ArrowRight' });
    expect(pageText()).toBe('2 / 3');
    await fireEvent.keyDown(doc, { key: 'ArrowLeft' });
    expect(pageText()).toBe('1 / 3');
  });

  it('interactive が false のときは iframe 内でも無視される', async () => {
    const { doc } = renderViewer(false);
    await fireEvent.keyDown(doc, { key: 'ArrowRight' });
    const current = doc.querySelectorAll('.slide[data-current]');
    expect(current.length).toBe(1);
    expect(current[0]).toBe(doc.querySelector('.slide'));
  });
});
