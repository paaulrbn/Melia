import { describe, expect, it } from 'vitest';
import { mixColors, posterPalette, type Rgb } from './posterColor';

describe('mixColors', () => {
  const grey: Rgb = [136, 146, 170];
  const orange: Rgb = [255, 120, 90];

  it('gives back each end exactly', () => {
    expect(mixColors(grey, orange, 0)).toEqual(grey);
    expect(mixColors(grey, orange, 1)).toEqual(orange);
  });

  it('keeps the red-to-blue order of the two ends on the way, with no channel leaving their range', () => {
    const middle = mixColors(grey, orange, 0.5);
    expect(middle[0]).toBeGreaterThan(grey[0]);
    expect(middle[0]).toBeLessThan(orange[0] + 1);
    expect(middle[2]).toBeLessThan(grey[2]);
    expect(middle[2]).toBeGreaterThan(orange[2] - 1);
  });
});

function pixels(...runs: [Rgb, number][]): number[] {
  return runs.flatMap(([color, count]) => Array.from({ length: count }, () => [...color, 255]).flat());
}

describe('posterPalette', () => {
  it('puts the most present vivid hue first', () => {
    const [first, second] = posterPalette(pixels([[20, 60, 200], 60], [[200, 40, 30], 30]));
    expect(first[2]).toBeGreaterThan(first[0]);
    expect(second[0]).toBeGreaterThan(second[2]);
  });

  it('ignores black and grey pixels', () => {
    const [first] = posterPalette(pixels([[5, 5, 5], 80], [[128, 128, 128], 10], [[30, 160, 60], 10]));
    expect(first[1]).toBe(230);
    expect(first[0]).toBeLessThan(first[1]);
  });

  it('falls back to a neutral colour for a black and white poster', () => {
    const [first, second, third] = posterPalette(pixels([[10, 10, 10], 50], [[220, 220, 220], 50]));
    expect(first).toEqual([200, 204, 212]);
    expect(second).toEqual(first);
    expect(third).toEqual(first);
  });
});
