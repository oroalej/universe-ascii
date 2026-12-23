import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { EARTH_RADIUS_KM, PARSEC_KM } from '@/core/stars/position.ts';

/** How the Earth looks from very far away. */

/** Share of sunlight that the full Earth sends straight back, compared with a white disc: arXiv 2507.22258. */
const GEOMETRIC_ALBEDO = 0.242;
/** Green light, km. */
const WAVELENGTH = 5.5e-10;

/** Days that light needs. */
export const lightDays = (km: number): number => km / SPEED_OF_LIGHT_KMS / 86_400;
export const lightYearsOf = (km: number): number => lightDays(km) / DAYS_PER_JULIAN_YEAR;

/** Width of a mirror, km, that just shows something this wide from this far away: Rayleigh's rule. */
export const mirrorFor = (wide: number, away: number): number => (1.22 * WAVELENGTH * away) / wide;

export interface EarthInTheirSky {
  /** Share of the disc of the Earth that is lit, 0 to 1. */
  lit: number;
  /** Between the Sun and the Earth in their sky, arcseconds. */
  apart: number;
  /** How many times brighter than the Earth the Sun is. */
  outshone: number;
}

/**
 * @param toSun from the Earth to the Sun, km
 * @param away the way from the Earth to whoever looks, of any length
 * @param distance of theirs, km
 */
export function earthInTheirSky(
  toSun: Readonly<Vec3>,
  away: Readonly<Vec3>,
  distance: number,
): EarthInTheirSky {
  const sun = length(toSun);
  const phase = Math.acos(Math.min(1, Math.max(-1, dot(toSun, away) / sun / length(away))));
  // A ball with an even, dull surface: Lambert's law.
  const light = (Math.sin(phase) + (Math.PI - phase) * Math.cos(phase)) / Math.PI;
  return {
    lit: (1 + Math.cos(phase)) / 2,
    apart: (sun * Math.sin(phase)) / AU_KM / (distance / PARSEC_KM),
    outshone: 1 / (GEOMETRIC_ALBEDO * light * (EARTH_RADIUS_KM / sun) ** 2),
  };
}

/** Width of the Earth in their sky, billionths of an arcsecond. */
export const earthWidth = (distance: number): number =>
  ((2 * EARTH_RADIUS_KM) / distance / DEG) * 3600 * 1e9;

export const SIGHT_SOURCES = [
  'Brightness of the Earth: geometric albedo 0.242, arXiv 2507.22258; light of a dull ball after Lambert',
  'Size of the mirror: Rayleigh’s rule for the sharpness of a telescope, in green light',
];
