import { addScaled, dot, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';
import { dateOf } from '@/core/visitors/visit.ts';

/**
 * The second bright spot next to the nucleus of Borisov: Jewitt et al. 2020, ApJL 896, L39. The Hubble
 * telescope saw it on 30 March 2020, but not on 28 March nor on 3 April. Probably boulders came off in the
 * outburst of early March, and broke up later.
 */
const SPOT = {
  left: dateOf('2020-03-09'),
  shows: dateOf('2020-03-28'),
  seen: dateOf('2020-03-30'),
  fades: dateOf('2020-03-31'),
  gone: dateOf('2020-04-03'),
  /** On the sky, km. */
  apart: 230,
};

/** How far the second spot is from the nucleus, km, and how bright, from 0 to 1. Null when there is none. */
export function secondSpotAt(tdb: number): { apart: number; shown: number } | null {
  const { left, shows, seen, fades, gone, apart } = SPOT;
  const shown = Math.min(ramp(tdb, shows, seen), 1 - ramp(tdb, fades, gone));
  if (shown <= 0) return null;
  return { apart: (apart * (tdb - left)) / (seen - left), shown };
}

/**
 * Which way it lies: due south on the sky, as seen from the Earth. How much closer to us or further away it
 * is than the nucleus is not known, so this is square to the line of sight.
 * @param sight from the Earth to the comet
 * @param north the celestial north pole
 */
export function southOnSky(sight: Readonly<Vec3>, north: Readonly<Vec3>): Vec3 {
  const along = dot(north, sight) / dot(sight, sight);
  const south = addScaled([0, 0, 0], scale([0, 0, 0], north, -1), sight, along);
  return normalize(south, south);
}
