import { jupiterSize } from '@/core/weather/jupiterWinds.ts';
import { interpolate, type Knot } from '@/core/weather/interpolate.ts';
import { centricLatitude } from '@/core/weather/latitude.ts';
import record from '@/core/weather/redSpotRecord.json' with { type: 'json' };
import type { SurfacePoint } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * Where the middle of the spot was, in degrees west on System II, counted on without a jump at 360.
 * Collected by Bill Gray, projectpluto.com/grs_lon.txt: 1831 to 1952 from B. M. Peek, "The Planet
 * Jupiter", 1957 and 1962 from single papers, 1964 to 1987 read off a graph, to 2009 from Sky &
 * Telescope, and from then on JUPOS. The last one is Sky & Telescope's for June 2026.
 */
const positions: readonly Knot[] = record.rows.map(([year, month, day, west]) => [
  calendarToTdb(year, month, day),
  west,
]);
export const RED_SPOT_RECORD = {
  start: positions[0][0],
  end: positions[positions.length - 1][0],
} as const;

/** Degrees per day at which it moves on after the record: 1.75 a month (Sky & Telescope, JUPOS). */
const DRIFT_NOW = 1.75 / 30.44;
/** Before 1831, the drift of the first years on record. */
const DRIFT_FIRST = (positions[1][1] - positions[0][1]) / (positions[1][0] - positions[0][0]);

/** Degrees west on System II, not reduced. */
export function redSpotSystem2(tdb: number): number {
  const { start, end } = RED_SPOT_RECORD;
  if (tdb > end) return interpolate(positions, end) + (tdb - end) * DRIFT_NOW;
  if (tdb < start) return positions[0][1] + (tdb - start) * DRIFT_FIRST;
  return interpolate(positions, tdb);
}

/**
 * System III less System II, degrees west. Both prime meridians as the IAU defines them, listed in
 * the Planetary Data System's encyclopedia (New Mexico State University).
 */
const systemsApart = (tdb: number): number => 284.95 - 43.3 + (870.536 - 870.27) * tdb;

/** Planetographic latitude: fit of Simon et al. 2018, AJ 155, 151, for 2017. */
const GRAPHIC_LATITUDE = -22.3;

/** The middle of the spot, planetocentric and east positive, on Jupiter's axes (System III). */
export function redSpotPlace(tdb: number): SurfacePoint {
  const lon = -(redSpotSystem2(tdb) + systemsApart(tdb));
  return {
    lat: centricLatitude(GRAPHIC_LATITUDE, jupiterSize),
    lon: lon - 360 * Math.round(lon / 360),
  };
}

const year = (value: number): number => (value - 2000) * 365.25;
/**
 * Length in degrees of longitude. About 40,000 km around 1880; a fit for 1943 to 1979 (Beebe &
 * Youngblood 1979) and one for 1979 to 2017, both in Simon et al. 2018; 11.6 in December 2025
 * (British Astronomical Association).
 */
const LENGTH: readonly Knot[] = [
  [year(1880), 34.3],
  [year(1943), 25.4],
  [year(1979), 21.3],
  [year(2017), 13.9],
  [year(2025.9), 11.6],
];
/** Height from north to south in degrees of latitude, Simon et al. 2018. */
const HEIGHT: readonly Knot[] = [
  [year(1979), 11.6],
  [year(2017), 9.8],
];

/** Size of the spot in degrees. */
export const redSpotSize = (tdb: number): { length: number; height: number } => ({
  length: interpolate(LENGTH, tdb),
  height: interpolate(HEIGHT, tdb),
});

/**
 * Days for one turn, against the clock: once around the ring of fastest wind, an ellipse of 12,410
 * by 11,270 km, at 99 m/s (Hubble in 2020, Wong et al. 2021, GRL 48, e2021GL093982).
 */
export const RED_SPOT_TURN_DAYS = 4.35;
