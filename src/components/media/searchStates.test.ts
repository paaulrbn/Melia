import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MoviesView } from '../movies/MoviesView';
import { SeriesView } from '../series/SeriesView';

const shared = {
  searchQuery: 'heat',
  searchResults: [],
  isSearching: false,
  hasSearchFailed: false,
  onRetrySearch: () => {},
  downloads: {},
  findInLibrary: () => undefined,
  isConfigLoaded: true,
  isConfigured: true,
  hasLoaded: true,
  hasLoadError: false,
  onOpenSettings: () => {},
};

const movies = (patch: Partial<ComponentProps<typeof MoviesView>> = {}) =>
  renderToStaticMarkup(
    createElement(MoviesView, {
      ...shared,
      movies: [],
      movieGroups: [],
      radarrQueue: {},
      onSelectMovie: () => {},
      onOpenAddMovie: () => {},
      ...patch,
    })
  );

const series = (patch: Partial<ComponentProps<typeof SeriesView>> = {}) =>
  renderToStaticMarkup(
    createElement(SeriesView, {
      ...shared,
      series: [],
      seriesGroups: [],
      sonarrQueue: [],
      onSelectSeries: () => {},
      onOpenAddSeries: () => {},
      ...patch,
    })
  );

describe.each([
  ['movies', movies, 'Radarr'],
  ['series', series, 'Sonarr'],
])('%s search', (_name, render, server) => {
  it('says "no result" only after an answer', () => {
    expect(render()).toContain('Aucun résultat');
    const failed = render({ hasSearchFailed: true });
    expect(failed).toContain('Recherche impossible');
    expect(failed).toContain('Réessayer');
    expect(failed).not.toContain('Aucun résultat');
  });

  it('says that the server is not configured', () => {
    const page = render({ isConfigured: false, hasSearchFailed: true });
    expect(page).toContain(`${server} n&#x27;est pas configuré.`);
    expect(page).not.toContain('Aucun résultat');
  });
});
