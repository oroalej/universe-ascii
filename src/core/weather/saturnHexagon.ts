import { planets } from '@/core/bodies/catalog/planets.ts';
import { interpolate, type Knot, ramp } from '@/core/weather/interpolate.ts';
import { degreesPerDay } from '@/core/weather/latitude.ts';
import { calendarToTdb } from '@/core/time/index.ts';

const saturnSize = planets.find(({ id }) => id === 'saturn')!.radius;

/** Planetocentric latitude of the six corners (Sánchez-Lavega et al. 2014) and of the sides. */
export const HEXAGON_LATITUDE = { corner: 74.7, side: 76.3 } as const;
/** From one corner to the opposite one, km. */
export const HEXAGON_WIDTH_KM = 30_000;
/** Before Voyager 1 nobody had seen it. */
export const HEXAGON_FOUND = calendarToTdb(1980, 11, 12);

/**
 * Drift in degrees west per day against System III: Voyager in 1980-81 and Cassini in 2008-14
 * (Sánchez-Lavega et al. 2014, GRL 41, 1425), Hubble in 1990-91 (Hueso et al. 2020, Icarus 336,
 * 113429), Cassini in 2014-17 (Fletcher et al. 2018, Nature Communications 9, 3564). In 2018-20 it
 * stood still within the errors (Sánchez-Lavega et al. 2021, GRL 48, e2021GL092461).
 */
const DRIFT: readonly Knot[] = [
  [calendarToTdb(1981, 8, 25), -0.0602],
  [calendarToTdb(1991, 1, 1), -0.036],
  [calendarToTdb(2008, 1, 1), 0.0129],
  [calendarToTdb(2014, 1, 1), 0.0129],
  [calendarToTdb(2014, 6, 25), 0.0099],
  [calendarToTdb(2017, 2, 12), 0.0099],
  [calendarToTdb(2018, 3, 29), 0],
];
/** In 2018 to 2020 the corners were near 0, 60, 120... degrees (Sánchez-Lavega et al. 2021). */
const AT_ZERO = calendarToTdb(2019, 7, 1);

export const hexagonDrift = (tdb: number): number => interpolate(DRIFT, tdb);

/** Longitude of one corner in degrees west, -30 to 30. The others follow every 60 degrees. */
export function hexagonCorner(tdb: number): number {
  // The drift is made of straight lines, so the middle of each piece gives its exact mean.
  const [from, to] = tdb < AT_ZERO ? [tdb, AT_ZERO] : [AT_ZERO, tdb];
  const breaks = DRIFT.map(([at]) => at).filter((at) => at > from && at < to);
  const ends = [from, ...breaks, to];
  let moved = 0;
  for (let i = 1; i < ends.length; i++) {
    moved += hexagonDrift((ends[i - 1] + ends[i]) / 2) * (ends[i] - ends[i - 1]);
  }
  const west = tdb < AT_ZERO ? -moved : moved;
  return west - 60 * Math.round(west / 60);
}

/**
 * Eastward wind around the pole in m/s, by planetocentric latitude: the jet of the hexagon and the
 * rim of the polar storm (Baines et al. 2009 and Antuñano et al. 2015, in Sayanagi et al. 2018,
 * "Saturn's Polar Atmosphere", arXiv 1609.09626). The slow winds between are read as nearly none.
 */
const WINDS: readonly Knot[] = [
  [70, 0],
  [72.5, 10],
  [75.5, 104],
  [77.5, 40],
  [80, 10],
  [84, 60],
  [88.3, 136],
];
export const polarWind = (centric: number): number => interpolate(WINDS, centric);

/** Rings of cloud that each turn as one, by latitude. Neighbours blend into each other. */
export const POLAR_RINGS = [71, 73.5, 75.5, 77.5, 80, 83, 86, 88.3] as const;
const turnsPerDay = POLAR_RINGS.map((lat) => degreesPerDay(polarWind(lat), lat, saturnSize) / 360);
/** How far each ring has turned eastward against System III, in turns from 0 to 1. */
export const polarTurns = (tdb: number): number[] =>
  turnsPerDay.map((rate) => {
    const turns = rate * tdb;
    return turns - Math.floor(turns);
  });

const SATURN_YEAR_DAYS = 10_759.22;
const SPRING = calendarToTdb(2009, 8, 11);

/**
 * How golden the haze inside the hexagon is, 0 to 1. Cassini saw it turn from blue in 2012 to gold
 * in 2016 (NASA PIA21049), after years of sunlight. That it turns back in the dark is assumed.
 */
export function polarHaze(tdb: number): number {
  const years = (tdb - SPRING) / SATURN_YEAR_DAYS;
  const phase = years - Math.floor(years);
  return ramp(0.1, 0.24, phase) * (1 - ramp(0.52, 0.72, phase));
}
