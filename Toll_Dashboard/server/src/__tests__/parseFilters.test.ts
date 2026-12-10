import { describe, it, expect } from 'vitest';
import { parseFilters } from '../lib/parseFilters.js';

describe('parseFilters', () => {
  it('rejects unknown params', () => {
    expect(() => parseFilters({ nope: '1' })).toThrow();
  });
  it('coerces numeric filter ids', () => {
    expect(parseFilters({ zone: '2', division: '5' })).toEqual({ zone: 2, division: 5 });
  });
  it('accepts circle as a numeric id (CR-06)', () => {
    expect(parseFilters({ circle: '7' })).toEqual({ circle: 7 });
    expect(parseFilters({ zone: '2', circle: '7', division: '5' })).toEqual({
      zone: 2, circle: 7, division: 5,
    });
  });
  it('rejects circle with invalid values', () => {
    expect(() => parseFilters({ circle: '-1' })).toThrow();
    expect(() => parseFilters({ circle: 'abc' })).toThrow();
  });
  it('accepts "none" for status filters', () => {
    expect(parseFilters({ civil: 'none' })).toEqual({ civil: 'none' });
  });
  it('rejects negative/zero ids', () => {
    expect(() => parseFilters({ zone: '-1' })).toThrow();
    expect(() => parseFilters({ zone: '0' })).toThrow();
  });
  it('allows an empty filter set', () => {
    expect(parseFilters({})).toEqual({});
  });
  it('passes q through', () => {
    expect(parseFilters({ q: 'SH-85' })).toEqual({ q: 'SH-85' });
  });
});
