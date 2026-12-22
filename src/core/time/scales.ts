import { DAYS_PER_JULIAN_YEAR, J2000_JD, SECONDS_PER_DAY } from '@/core/constants.ts';
import { deltaT } from '@/core/time/deltaT.ts';
import { LEAP_SECONDS, LEAP_SECOND_ERA_START_MS, TT_MINUS_TAI } from '@/core/time/leapSeconds.ts';

const MS_PER_DAY = SECONDS_PER_DAY * 1000;
/** Unix-style millisecond count of 2000-01-01 12:00, read in whichever scale is being converted. */
const J2000_MS = Date.UTC(2000, 0, 1, 12);

const decimalYear = (ms: number): number =>
  2000 + (ms - J2000_MS) / (MS_PER_DAY * DAYS_PER_JULIAN_YEAR);

/**
 * TT minus UTC in seconds at a UTC instant.
 *
 * - 1972 onwards: 32.184 s plus the tabulated TAI-UTC. After the last known
 *   leap second the value is held constant, since future ones are unpredictable.
 * - Before 1972: UTC did not exist in its present form, so civil time is
 *   treated as UT1 and Delta T is used.
 */
export function ttMinusUtc(utcMs: number): number {
  if (utcMs < LEAP_SECOND_ERA_START_MS) return deltaT(decimalYear(utcMs));
  for (let i = LEAP_SECONDS.length - 1; i > 0; i--) {
    if (utcMs >= LEAP_SECONDS[i][0]) return TT_MINUS_TAI + LEAP_SECONDS[i][1];
  }
  return TT_MINUS_TAI + LEAP_SECONDS[0][1];
}

/** Same offset, looked up from the TT side so that the conversion can be inverted. */
function ttMinusUtcFromTt(ttMs: number): number {
  for (let i = LEAP_SECONDS.length - 1; i >= 0; i--) {
    const offset = TT_MINUS_TAI + LEAP_SECONDS[i][1];
    if (ttMs >= LEAP_SECONDS[i][0] + offset * 1000) return offset;
  }
  // Delta T changes by under 1e-7 s per second, so two passes reach rounding error.
  let offset = deltaT(decimalYear(ttMs));
  for (let i = 0; i < 2; i++) offset = deltaT(decimalYear(ttMs - offset * 1000));
  return offset;
}

/**
 * TDB minus TT in seconds: the main annual term caused by Earth's orbital
 * eccentricity, amplitude 1.657 ms. Same formula and constants as the NAIF
 * leap-second kernel; the neglected terms stay below about 30 microseconds.
 */
export function tdbMinusTt(daysSinceJ2000: number): number {
  const meanAnomaly = 6.239996 + 1.99096871e-7 * daysSinceJ2000 * SECONDS_PER_DAY;
  return 1.657e-3 * Math.sin(meanAnomaly + 1.671e-2 * Math.sin(meanAnomaly));
}

/** Unix milliseconds (UTC) to TDB days since J2000.0. */
export function utcMsToTdb(unixMs: number): number {
  const tt = (unixMs - J2000_MS + ttMinusUtc(unixMs) * 1000) / MS_PER_DAY;
  return tt + tdbMinusTt(tt) / SECONDS_PER_DAY;
}

/**
 * TDB days since J2000.0 to Unix milliseconds (UTC).
 * Unix time cannot represent 23:59:60, so an inserted leap second repeats the
 * first second of the next day.
 */
export function tdbToUtcMs(tdb: number): number {
  const tt = tdb - tdbMinusTt(tdb) / SECONDS_PER_DAY;
  const ttMs = J2000_MS + tt * MS_PER_DAY;
  return ttMs - ttMinusUtcFromTt(ttMs) * 1000;
}

export const tdbToJd = (tdb: number): number => tdb + J2000_JD;
export const jdToTdb = (jd: number): number => jd - J2000_JD;

/**
 * UT1 days since 2000-01-01 12:00 UT1, the argument of the Earth rotation angle.
 *
 * From 1972 UT1 is taken equal to UTC. Leap seconds keep the two within 0.9 s
 * (at most 14 arcseconds of rotation), and using the same assumption for the
 * future keeps the Sun overhead where the displayed clock says it should be.
 */
export const ut1Days = (tdb: number): number => (tdbToUtcMs(tdb) - J2000_MS) / MS_PER_DAY;
