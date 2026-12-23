import { tdbToUtcMs, utcMsToTdb } from '@/core/time/scales.ts';

/**
 * Unix milliseconds of a proleptic Gregorian date. `Date.UTC` maps years 0-99
 * to 1900-1999, so the year is set separately.
 */
export function utcMs(year: number, month = 1, day = 1, hour = 0, minute = 0, second = 0): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, 0, 0);
  // Added afterwards so that fractional seconds survive.
  return date.getTime() + second * 1000;
}

/** Calendar date (UTC, proleptic Gregorian) to TDB days since J2000.0. */
export const calendarToTdb = (...args: Parameters<typeof utcMs>): number =>
  utcMsToTdb(utcMs(...args));

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

/** "2026-12-22 01:10:06". Seconds are truncated, as on a clock. */
export function formatUtc(tdb: number): string {
  // Rounding to the millisecond first hides the sub-microsecond noise of the
  // conversion, which could otherwise show 05 instead of 06.
  const date = new Date(Math.round(tdbToUtcMs(tdb)));
  if (Number.isNaN(date.getTime())) return 'invalid date';
  const year = date.getUTCFullYear();
  const yearText = year < 0 ? `-${pad(-year, 4)}` : pad(year, 4);
  return (
    `${yearText}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`
  );
}

export const MONTHS: readonly string[] =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
