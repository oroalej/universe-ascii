import { planets } from '@/core/bodies/catalog/planets.ts';
import { interpolate, type Knot } from '@/core/weather/interpolate.ts';
import { centricLatitude, degreesPerDay } from '@/core/weather/latitude.ts';

export const jupiterSize = planets.find(({ id }) => id === 'jupiter')!.radius;

/**
 * Eastward wind at the peak of each jet: planetographic latitude, and m/s against System III.
 * Cassini in December 2000, the same month as the map, from the British Astronomical Association's
 * reference list of Jupiter's jets (2013). Hubble 1995-98 where Cassini has none.
 */
const JETS: readonly Knot[] = [
  [-90, 0],
  [-66.8, 33.9],
  [-60.8, 22],
  [-52.4, 37.9],
  [-43, 42.6],
  [-35.8, 34.2],
  [-32, -16.1],
  [-26.7, 48.1],
  [-19.7, -62],
  [-7.1, 136.9],
  [-1.5, 79.2],
  [6.8, 113.9],
  [17.1, -20.1],
  [23.9, 136.2],
  [31, -24.8],
  [34.9, 31.8],
  [39.1, -14.7],
  [42.8, 18.6],
  [47.1, 14.5],
  [55.9, 19.9],
  [64.1, 17.7],
  [68.7, 27.5],
  [90, 0],
];
const jets: readonly Knot[] = JETS.map(([lat, speed]) => [
  centricLatitude(lat, jupiterSize),
  speed,
]);

/** Wind at a planetocentric latitude, m/s eastward. Straight lines join the jets. */
export const jupiterWind = (centric: number): number => interpolate(jets, centric);

/** The same as degrees of longitude per day. Still at the poles, where there are no jets. */
export const jupiterDrift = (centric: number): number =>
  Math.abs(centric) > 80 ? 0 : degreesPerDay(jupiterWind(centric), centric, jupiterSize);
