import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { Hyperbola } from '@/core/physics/hyperbola.ts';

/**
 * Apophis at its closest to the Earth, 13 April 2029, 21:45:04 UTC. From orbit 220 of JPL, the same as in
 * public/data/ephemeris/apophis.bin; JPL gives 38,011 km from the middle of the Earth, give or take 3 km.
 */
export const FLYBY = {
  /** Gravitational parameter of the Earth, km^3/s^2, DE440. */
  gm: 398600.435507,
  /** TDB days since J2000. */
  closest: 10695.4070922,
  /** From the Earth, ICRF, km and km/s. */
  position: [-19106.4642, 27237.4943, 18382.8569],
  velocity: [6.3339333, 2.3879723, 3.0450484],
} as const;

/** Mean radii, km. */
export const EARTH_KM = 6371.0084;
/** From the middle of the Earth to a satellite that stays above one place, km. */
export const TV_SATELLITES_KM = 42_164;
/** The same for the satellites that tell us where we are, of which GPS has 6 rings, tilted by 55 degrees. */
export const GPS = { km: 26_560, tilt: 55, rings: 6 } as const;
/** Mean distance of the Moon, km. */
export const MOON_KM = 384_399;

const ecliptic = (way: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, way);

/** Its path past the Earth as if there were only those two, on ecliptic axes. */
export const passing = new Hyperbola(FLYBY.gm, ecliptic(FLYBY.position), ecliptic(FLYBY.velocity));

/** The axis of the Earth, on ecliptic axes. */
export const EARTH_AXIS: Readonly<Vec3> = ecliptic([0, 0, 1]);
