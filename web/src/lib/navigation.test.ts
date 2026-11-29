import { describe, expect, it } from 'vitest';
import { navSection } from './navigation';

describe('navSection', () => {
  it.each([
    ['/', 'home'],
    ['/index.html', 'home'],
    ['/index', 'home'],
    ['/articles/foo', 'home'],
    ['/slides', 'slides'],
    ['/slides/', 'slides'],
    ['/slides/aws-emulator-hands-on', 'slides'],
    ['/slides.html', 'slides'],
    ['/reviews', 'reviews'],
    ['/reviews/nicomachean-ethics-vol1', 'reviews'],
    ['/search', undefined],
    ['/contact', undefined],
    ['/slidesfoo', undefined]
  ])('%s → %s', (pathname, expected) => {
    expect(navSection(pathname)).toBe(expected);
  });
});
