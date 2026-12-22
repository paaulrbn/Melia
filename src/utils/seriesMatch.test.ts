import { describe, expect, it } from 'vitest';
import { findSeriesByName, resolveSeriesForEntry, sameTitle, titleKey } from './seriesMatch';

const series = (id: number, title: string, year?: number) => ({ id, title, year });

describe('title comparison', () => {
  it.each([
    ['Star Wars: Andor', 'Star Wars - Andor'],
    ['What If...?', 'What If..._'],
    ['AC/DC', 'AC -DC'],
    ['Élite', 'Élite'.normalize('NFD')],
    ['CON', '_CON'],
  ])('matches %s with its folder name', (title, folder) => {
    expect(sameTitle(title, folder)).toBe(true);
  });

  it('compares a title made of punctuation as it is', () => {
    expect(titleKey('!!!')).toBe('');
    expect(sameTitle('!!!', '!!!')).toBe(true);
    expect(sameTitle('!!!', '???')).toBe(false);
  });
});

describe('findSeriesByName', () => {
  const old = series(1, 'Doctor Who', 1963);
  const recent = series(2, 'Doctor Who (2005)', 2005);

  it('tells two series of the same name apart by their year', () => {
    expect(findSeriesByName('Doctor Who (1963)', [old, recent])).toBe(old);
    expect(findSeriesByName('Doctor Who (2005)', [old, recent])).toBe(recent);
    expect(findSeriesByName('Doctor Who (2005) (2005)', [old, recent])).toBe(recent);
  });

  it('never attaches another year, nor guesses without one', () => {
    expect(findSeriesByName('Doctor Who (1963)', [recent])).toBeUndefined();
    expect(findSeriesByName('Doctor Who (2005)', [old])).toBeUndefined();
    expect(findSeriesByName('Doctor Who', [old, recent])).toBeUndefined();
  });

  it('accepts the title alone when a single series fits', () => {
    const andor = series(3, 'Star Wars: Andor', 2022);
    expect(findSeriesByName('Star Wars - Andor', [old, andor])).toBe(andor);
    const unknownYear = series(4, 'Dark', 0);
    expect(findSeriesByName('Dark (2017)', [unknownYear])).toBe(unknownYear);
  });

  it('trusts the series id of an entry over its title', () => {
    expect(resolveSeriesForEntry({ title: 'Doctor Who', seriesId: 2 }, [old, recent])).toBe(recent);
    expect(resolveSeriesForEntry({ title: 'Doctor Who', seriesId: 9 }, [old])).toBeUndefined();
  });
});
