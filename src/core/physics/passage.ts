import { dot, cross, length, normalize, type Vec3 } from '@/core/math/vec3.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';

/** The hyperbola of something that is too fast to stay: it comes by once. */
export interface Passage {
  /** Above 1. The larger, the straighter the path. */
  eccentricity: number;
  /** Closest distance, km. */
  closest: number;
  /** What is left of its speed far away, km/s. */
  excessSpeed: number;
  /** Unit normal of the plane that it moves in. */
  normal: Vec3;
}

/**
 * The hyperbola that touches a trajectory at one instant. Returns null for something that stays.
 * @param state relative to the body that it passes, km and km/s
 * @param mu GM of both together, km^3/s^2
 */
export function passageOf(
  { position, velocity }: Readonly<StateVector>,
  mu: number,
): Passage | null {
  const excess = dot(velocity, velocity) - (2 * mu) / length(position);
  if (!(excess > 0)) return null;
  const spin = cross([0, 0, 0], position, velocity);
  const eccentricity = Math.sqrt(1 + (excess * dot(spin, spin)) / mu ** 2);
  return {
    eccentricity,
    closest: dot(spin, spin) / mu / (1 + eccentricity),
    excessSpeed: Math.sqrt(excess),
    normal: normalize([0, 0, 0], spin),
  };
}
