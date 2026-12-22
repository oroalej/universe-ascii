import { describe, expect, it } from 'vitest';
import {
  calendarToTdb,
  deltaT,
  formatUtc,
  tdbToJd,
  tdbToUtcMs,
  ttMinusUtc,
  ut1Days,
  utcMs,
  utcMsToTdb,
} from '@/core/time/index.ts';

const SECOND = 1 / 86400;

describe('UTC to TDB', () => {
  it('places J2000.0 at 11:58:55.816 UTC', () => {
    // 12:00:00 TT = 11:59:27.816 TAI = 11:58:55.816 UTC; TDB-TT is under 0.1 ms then.
    expect(Math.abs(utcMsToTdb(Date.UTC(2000, 0, 1, 11, 58, 55, 816)))).toBeLessThan(2e-3 * SECOND);
  });

  it('uses the tabulated leap seconds', () => {
    expect(ttMinusUtc(Date.UTC(1972, 0, 1))).toBeCloseTo(42.184, 9);
    expect(ttMinusUtc(Date.UTC(1992, 5, 30, 23, 59, 59))).toBeCloseTo(58.184, 9);
    expect(ttMinusUtc(Date.UTC(1992, 6, 1))).toBeCloseTo(59.184, 9);
    expect(ttMinusUtc(Date.UTC(2016, 11, 31))).toBeCloseTo(68.184, 9);
    expect(ttMinusUtc(Date.UTC(2026, 11, 22))).toBeCloseTo(69.184, 9);
    expect(ttMinusUtc(Date.UTC(2190, 0, 1))).toBeCloseTo(69.184, 9);
  });

  it('counts the inserted second across a leap', () => {
    const before = utcMsToTdb(Date.UTC(2016, 11, 31, 23, 59, 59));
    const after = utcMsToTdb(Date.UTC(2017, 0, 1));
    expect((after - before) / SECOND).toBeCloseTo(2, 5);
  });

  it('round-trips over 1800-2200, including around leap seconds', () => {
    for (let year = 1800; year <= 2200; year += 7) {
      const ms = utcMs(year, 3, 14, 15, 9, 26);
      expect(Math.abs(tdbToUtcMs(utcMsToTdb(ms)) - ms)).toBeLessThan(0.01);
    }
    for (const ms of [Date.UTC(2017, 0, 1), Date.UTC(2016, 11, 31, 23, 59, 59, 999)]) {
      expect(Math.abs(tdbToUtcMs(utcMsToTdb(ms)) - ms)).toBeLessThan(0.01);
    }
  });
});

describe('Delta T', () => {
  // NASA eclipse web site, historical table (telescopic era) and observed values.
  it.each([
    [1800, 14, 0.5],
    [1850, 7, 0.5],
    [1900, -3, 0.5],
    [1950, 29, 0.5],
    [2000, 63.8, 0.1],
  ])('matches the published value for %i', (year, expected, tolerance) => {
    expect(Math.abs(deltaT(year) - expected)).toBeLessThan(tolerance);
  });

  it('has no large jumps between polynomials', () => {
    for (const year of [1700, 1800, 1860, 1900, 1920, 1941, 1961, 1986, 2005, 2050, 2150]) {
      expect(Math.abs(deltaT(year) - deltaT(year - 1e-6))).toBeLessThan(1);
    }
  });
});

describe('derived values', () => {
  it('converts to Julian date', () => {
    expect(tdbToJd(0)).toBe(2451545);
  });

  it('takes UT1 as UTC after 1972', () => {
    expect(ut1Days(calendarToTdb(2026, 12, 22, 12))).toBeCloseTo(9852, 8);
  });

  it('formats dates in and out of the usual Date range', () => {
    expect(formatUtc(calendarToTdb(2026, 12, 22, 1, 10, 6))).toBe('2026-12-22 01:10:06');
    expect(formatUtc(calendarToTdb(1800, 1, 1))).toBe('1800-01-01 00:00:00');
    expect(formatUtc(calendarToTdb(2200, 12, 31, 23, 59, 59))).toBe('2200-12-31 23:59:59');
    expect(formatUtc(calendarToTdb(33, 4, 3))).toBe('0033-04-03 00:00:00');
    expect(formatUtc(Number.NaN)).toBe('invalid date');
  });
});
