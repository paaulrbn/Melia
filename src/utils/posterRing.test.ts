import { describe, expect, it } from 'vitest';
import { layoutPosterRing, type Box } from './posterRing';

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('layoutPosterRing', () => {
  const layout = layoutPosterRing(30, 1400, 900);

  it('gives one slot per poster', () => {
    expect(layout.slots).toHaveLength(30);
  });

  it('keeps every slot inside the window and out of the centre', () => {
    for (const slot of layout.slots) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.x + slot.width).toBeLessThanOrEqual(1400);
      expect(slot.y + slot.height).toBeLessThanOrEqual(900);
      expect(overlaps(slot, layout.center)).toBe(false);
    }
  });

  it('never overlaps two slots', () => {
    layout.slots.forEach((a, i) =>
      layout.slots.slice(i + 1).forEach(b => expect(overlaps(a, b)).toBe(false))
    );
  });

  it('makes the posters bigger when there are fewer', () => {
    expect(layoutPosterRing(6, 1400, 900).slots[0].width).toBeGreaterThan(layout.slots[0].width);
  });
});
