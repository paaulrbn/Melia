import { useState, useRef, useCallback } from 'react';
import { Config, LookupMovie, LookupSeries } from '../types';
import { searchRadarrMovies } from '../services/radarr';
import { searchSonarrSeries } from '../services/sonarr';
import { searchKey } from '../utils/search';

export function useSearch(config: Config) {
  // Movie search
  const [movieSearchQuery, setMovieSearchQuery] = useState('');
  const [movieSearchResults, setMovieSearchResults] = useState<LookupMovie[]>([]);
  const [isMovieSearching, setIsMovieSearching] = useState(false);
  // The server did not answer: not the same as an answer without results
  const [hasMovieSearchFailed, setHasMovieSearchFailed] = useState(false);
  const movieTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const movieRequestIdRef = useRef(0);
  // Key of the search running or shown: same key, same results, no new request
  const movieKeyRef = useRef('');

  // Series search
  const [seriesSearchQuery, setSeriesSearchQuery] = useState('');
  const [seriesSearchResults, setSeriesSearchResults] = useState<LookupSeries[]>([]);
  const [isSeriesSearching, setIsSeriesSearching] = useState(false);
  const [hasSeriesSearchFailed, setHasSeriesSearchFailed] = useState(false);
  const seriesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seriesRequestIdRef = useRef(0);
  const seriesKeyRef = useRef('');

  const handleMovieSearch = useCallback(
    (term: string) => {
      setMovieSearchQuery(term);
      // Only the case or the spaces changed (autocorrect): keep the search as it is
      const key = searchKey(term);
      if (key === movieKeyRef.current) return;
      movieKeyRef.current = key;
      if (movieTimer.current) clearTimeout(movieTimer.current);
      const requestId = ++movieRequestIdRef.current;
      setHasMovieSearchFailed(false);

      if (!term.trim()) {
        setMovieSearchResults([]);
        setIsMovieSearching(false);
        return;
      }

      setIsMovieSearching(true);
      movieTimer.current = setTimeout(async () => {
        const baseUrl = config['RADARR_BASE_URL'];
        const apiKey = config['RADARR_API_KEY'];
        if (!baseUrl || !apiKey) {
          if (requestId === movieRequestIdRef.current) {
            setMovieSearchResults([]);
            setHasMovieSearchFailed(true);
            setIsMovieSearching(false);
          }
          return;
        }

        try {
          const data = await searchRadarrMovies(term);
          if (requestId === movieRequestIdRef.current) {
            setMovieSearchResults(data);
          }
        } catch {
          if (requestId === movieRequestIdRef.current) {
            setMovieSearchResults([]);
            setHasMovieSearchFailed(true);
          }
        } finally {
          if (requestId === movieRequestIdRef.current) {
            setIsMovieSearching(false);
          }
        }
      }, 350);
    },
    [config]
  );

  const retryMovieSearch = useCallback(() => {
    movieKeyRef.current = '';
    handleMovieSearch(movieSearchQuery);
  }, [handleMovieSearch, movieSearchQuery]);

  const clearMovieSearch = useCallback(() => {
    movieKeyRef.current = '';
    movieRequestIdRef.current++;
    if (movieTimer.current) clearTimeout(movieTimer.current);
    setMovieSearchQuery('');
    setMovieSearchResults([]);
    setHasMovieSearchFailed(false);
    setIsMovieSearching(false);
  }, []);

  const handleSeriesSearch = useCallback(
    (term: string) => {
      setSeriesSearchQuery(term);
      const key = searchKey(term);
      if (key === seriesKeyRef.current) return;
      seriesKeyRef.current = key;
      if (seriesTimer.current) clearTimeout(seriesTimer.current);
      const requestId = ++seriesRequestIdRef.current;
      setHasSeriesSearchFailed(false);

      if (!term.trim()) {
        setSeriesSearchResults([]);
        setIsSeriesSearching(false);
        return;
      }

      setIsSeriesSearching(true);
      seriesTimer.current = setTimeout(async () => {
        const baseUrl = config['SONARR_BASE_URL'];
        const apiKey = config['SONARR_API_KEY'];
        if (!baseUrl || !apiKey) {
          if (requestId === seriesRequestIdRef.current) {
            setSeriesSearchResults([]);
            setHasSeriesSearchFailed(true);
            setIsSeriesSearching(false);
          }
          return;
        }

        try {
          const data = await searchSonarrSeries(term);
          if (requestId === seriesRequestIdRef.current) {
            setSeriesSearchResults(data);
          }
        } catch {
          if (requestId === seriesRequestIdRef.current) {
            setSeriesSearchResults([]);
            setHasSeriesSearchFailed(true);
          }
        } finally {
          if (requestId === seriesRequestIdRef.current) {
            setIsSeriesSearching(false);
          }
        }
      }, 350);
    },
    [config]
  );

  const retrySeriesSearch = useCallback(() => {
    seriesKeyRef.current = '';
    handleSeriesSearch(seriesSearchQuery);
  }, [handleSeriesSearch, seriesSearchQuery]);

  const clearSeriesSearch = useCallback(() => {
    seriesKeyRef.current = '';
    seriesRequestIdRef.current++;
    if (seriesTimer.current) clearTimeout(seriesTimer.current);
    setSeriesSearchQuery('');
    setSeriesSearchResults([]);
    setHasSeriesSearchFailed(false);
    setIsSeriesSearching(false);
  }, []);

  return {
    // Movies
    searchQuery: movieSearchQuery,
    searchResults: movieSearchResults,
    isSearching: isMovieSearching,
    hasSearchFailed: hasMovieSearchFailed,
    handleSearch: handleMovieSearch,
    retrySearch: retryMovieSearch,
    clearSearch: clearMovieSearch,
    // Series
    seriesSearchQuery,
    seriesSearchResults,
    isSeriesSearching,
    hasSeriesSearchFailed,
    handleSeriesSearch,
    retrySeriesSearch,
    clearSeriesSearch,
  };
}
