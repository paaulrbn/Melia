import { describe, expect, it } from 'vitest';
import { describeGroupSummary, formatEpisodeLabel } from './transferDetails';

describe('describeGroupSummary', () => {
  it('says how many episodes, without any time left', () => {
    expect(describeGroupSummary(3)).toBe('3 épisodes');
    expect(describeGroupSummary(1)).toBe('1 épisode');
  });
});

describe('formatEpisodeLabel', () => {
  it('joins the tag and the title', () => {
    expect(formatEpisodeLabel('S01E02', 'Pilote', true)).toBe('S01E02 Pilote');
  });

  it('keeps the tag alone when the title says nothing more', () => {
    expect(formatEpisodeLabel('S01E02', 'Épisode 2', false)).toBe('S01E02');
    expect(formatEpisodeLabel('S01E02', '', true)).toBe('S01E02');
  });
});
