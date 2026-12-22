import type { Exoplanet, NearbyStar } from '@/core/stars/catalogue.ts';
import { AU_KM } from '@/core/constants.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';

/** Absolute visual magnitude of the Sun: Willmer 2018, ApJS 236, 47. */
const SUN_ABSOLUTE_MAGNITUDE = 4.81;
/** Light-years in ten parsecs, the distance at which absolute magnitudes are given. */
const TEN_PARSECS = 32.61563777;

/** How bright a star looks from somewhere else, in magnitudes. Distances in the same unit. */
export const magnitudeFrom = (fromEarth: number, earthDistance: number, distance: number) =>
  fromEarth + 5 * Math.log10(distance / earthDistance);

/** The Sun as a star in the sky of somebody else, at a distance in light-years. */
export const sunMagnitude = (lightYears: number): number =>
  SUN_ABSOLUTE_MAGNITUDE + 5 * Math.log10(lightYears / TEN_PARSECS);

/** Starlight that reaches a planet, on average, compared with sunlight at the Earth. */
export const starlight = (star: NearbyStar, planet: Exoplanet): number =>
  star.luminosity / (planet.axis ** 2 * Math.sqrt(1 - planet.eccentricity ** 2));

/**
 * Temperature of a planet in kelvin that reflects as much light as the Earth, 30 percent, and
 * spreads the warmth all around, without the help of an atmosphere. The Earth comes to 255 K.
 */
export function balanceTemperature(star: NearbyStar, planet: Exoplanet): number {
  const spread = Math.sqrt((star.radius * SUN_RADIUS_KM) / (2 * planet.axis * AU_KM));
  return star.temperature * spread * 0.7 ** 0.25;
}

/**
 * Limits of the starlight that lets water stay liquid under an atmosphere like the Earth's, for a
 * planet of one Earth mass: the runaway and the maximum greenhouse limits of Kopparapu et al. 2014,
 * ApJL 787, L29, table 1.
 */
const LIMITS = {
  inner: [1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15],
  outer: [0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16],
} as const;
/** Temperatures of the stars that the limits were worked out for. */
const VALID = { from: 2600, to: 7200 };

/** Inner and outer distance, au. Null for stars that were not covered. */
export function habitableZone(star: NearbyStar): { inner: number; outer: number } | null {
  if (star.temperature > VALID.to || star.temperature < VALID.from - 100) return null;
  const t = Math.max(star.temperature, VALID.from) - 5780;
  const edge = ([s, a, b, c, d]: readonly number[]) =>
    Math.sqrt(star.luminosity / (s + a * t + b * t ** 2 + c * t ** 3 + d * t ** 4));
  return { inner: edge(LIMITS.inner), outer: edge(LIMITS.outer) };
}
