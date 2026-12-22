import { AU_KM, DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { escapeVelocity, meanDensity, surfaceGravity } from '@/core/physics/properties.ts';
import type { Exoplanet, NearbyStar } from '@/core/stars/catalogue.ts';
import { EARTH_RADIUS_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';

/** Nominal value for the Earth, km^3/s^2: IAU 2015 Resolution B3. */
const EARTH_GM = 398_600.4;
/** Largest radius of a planet that is probably rock, in Earth radii: Rogers 2015, ApJ 801, 41. */
export const LARGEST_ROCKY = 1.6;
/**
 * Closer to a star than this, au, times the cube root of its mass, the tide has stopped the spin of
 * a planet like the Earth within 4.5 billion years: Kasting et al. 1993, Icarus 101, 108.
 */
const TIDAL_LOCK_AU = 0.46;

/** Gravity in m/s^2, escape speed in km/s and density in g/cm^3. */
export function bulkOf({ mass, radius }: Pick<Exoplanet, 'mass' | 'radius'>) {
  const gm = mass * EARTH_GM;
  const km = radius * EARTH_RADIUS_KM;
  return {
    gravity: surfaceGravity(gm, km),
    escape: escapeVelocity(gm, km),
    density: meanDensity(gm, { mean: km }),
  };
}

/** Whether both the size and the mass were measured, so that what follows from them is solid. */
export const isWeighed = ({ transits, leastMass, mostMass, massFromSize }: Exoplanet): boolean =>
  transits && !leastMass && !mostMass && !massFromSize;

/** Mean speed on the orbit, km/s, for a circle of the same size. */
export const orbitalSpeed = ({ axis, period }: Exoplanet): number =>
  (TAU * axis * AU_KM) / (period * SECONDS_PER_DAY);

/** Share of the star that a planet covers when it passes in front of it. */
export const transitDepth = (star: NearbyStar, planet: Exoplanet): number =>
  ((planet.radius * EARTH_RADIUS_KM) / (star.radius * SUN_RADIUS_KM)) ** 2;

/** Whether one side of a rocky planet most likely always faces the star. */
export const isLocked = ({ mass }: NearbyStar, { axis, radius }: Exoplanet): boolean =>
  mass !== undefined && radius < LARGEST_ROCKY && axis < TIDAL_LOCK_AU * Math.cbrt(mass);

/** Days in the year of a planet at a distance in au from a star: Kepler's third law. */
export const yearAt = (axis: number, starMass: number): number =>
  DAYS_PER_JULIAN_YEAR * Math.sqrt(axis ** 3 / starMass);
