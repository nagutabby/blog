import { describe, expect, it } from 'vitest';
import { floating, floatingCircle, floatingHover } from './floating';

describe('影で浮かせるデザイン', () => {
  it('暗い背景でも見えるよう、濃い黒の影を使う', () => {
    expect(floating.split(' ')).toEqual(['shadow-lg', 'shadow-black/60']);
  });

  it('クリックできる要素は、ホバーで持ち上げて影を強くする', () => {
    expect(floatingHover.split(' ')).toEqual(expect.arrayContaining(['transition', 'hover:-translate-y-0.5', 'hover:shadow-xl']));
  });

  it('丸いアイコンは48pxの円で、影と持ち上げを含む', () => {
    expect(floatingCircle.split(' ')).toEqual(
      expect.arrayContaining(['size-12', 'rounded-full', 'cursor-pointer', ...floating.split(' '), ...floatingHover.split(' ')])
    );
  });
});
