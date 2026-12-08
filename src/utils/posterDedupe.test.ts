import { describe, expect, it } from 'vitest';
import { areSimilar, groupSimilar, similarity, thumbnailFromPixels, type Thumbnail } from './posterDedupe';

const SIZE = 92 * 138;

/** RGBA pixels 92 x 138: `draw` gives the gray level, `tint` shifts the colour. */
function picture(draw: (x: number, y: number) => number, tint = 0): Thumbnail {
  const rgba = new Uint8ClampedArray(SIZE * 4);
  for (let y = 0; y < 138; y++) {
    for (let x = 0; x < 92; x++) {
      const i = (y * 92 + x) * 4;
      const v = draw(x, y);
      rgba[i] = v + tint;
      rgba[i + 1] = v;
      rgba[i + 2] = v - tint;
      rgba[i + 3] = 255;
    }
  }
  return thumbnailFromPixels(rgba, 92, 138);
}

const disc = (cx: number, cy: number, r: number) => (x: number, y: number) =>
  (x - cx) ** 2 + (y - cy) ** 2 < r * r ? 220 : 30;

const stripes = (x: number) => (Math.floor(x / 12) % 2 ? 200 : 40);

describe('similarity', () => {
  it('is 1 for the same picture', () => {
    const a = picture(disc(46, 55, 28));
    expect(similarity(a, a)).toBeCloseTo(1, 5);
  });

  it('stays high when the picture is shifted a little', () => {
    expect(similarity(picture(disc(46, 55, 28)), picture(disc(54, 63, 28)))).toBeGreaterThan(0.61);
  });

  it('is low for unrelated pictures', () => {
    expect(similarity(picture(disc(46, 55, 28)), picture(stripes))).toBeLessThan(0.61);
  });
});

describe('areSimilar', () => {
  it('needs the colours to match too', () => {
    const a = picture(disc(46, 55, 28));
    expect(areSimilar(a, picture(disc(50, 59, 28)))).toBe(true);
    expect(areSimilar(a, picture(disc(46, 55, 28), 120))).toBe(false);
  });
});

describe('groupSimilar', () => {
  it('groups similar items under the first one and leaves items without a thumbnail alone', () => {
    const thumbnails: Record<string, Thumbnail | null> = {
      a: picture(disc(46, 55, 28)),
      b: picture(disc(50, 59, 28)),
      c: picture(stripes),
      d: null,
      e: null,
    };
    expect(groupSimilar(['a', 'b', 'c', 'd', 'e'], item => thumbnails[item])).toEqual([['a', 'b'], ['c'], ['d'], ['e']]);
  });
});
