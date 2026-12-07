import { describe, expect, it } from 'vitest';
import {
  clampSidebarWidth,
  parseStoredSidebarWidth,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from './sidebarWidth';

describe('clampSidebarWidth', () => {
  it('keeps the width between the bounds, in whole pixels', () => {
    expect(clampSidebarWidth(250.6)).toBe(251);
    expect(clampSidebarWidth(10)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(2000)).toBe(SIDEBAR_MAX_WIDTH);
  });

  it('falls back to the default on a broken value', () => {
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_DEFAULT_WIDTH);
  });
});

describe('parseStoredSidebarWidth', () => {
  it('reads a stored width, or gives the default', () => {
    expect(parseStoredSidebarWidth('300')).toBe(300);
    expect(parseStoredSidebarWidth(null)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('abc')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('9999')).toBe(SIDEBAR_MAX_WIDTH);
  });
});
