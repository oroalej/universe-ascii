import { DAYS_PER_JULIAN_YEAR, SECONDS_PER_DAY } from '@/core/constants.ts';
import { addScaled, dot, length, type Vec3 } from '@/core/math/vec3.ts';
import { type NearbyStar, stars } from '@/core/stars/catalogue.ts';
import { skyAxes, starDistanceKm, starPosition } from '@/core/stars/position.ts';

const RADIANS_PER_MAS = Math.PI / 648_000_000;
const SECONDS_PER_YEAR = DAYS_PER_JULIAN_YEAR * SECONDS_PER_DAY;

/**
 * Years from today over which a star keeps to a straight line well enough. The pull of the Galaxy
 * bends the paths only over millions of years, but errors in the measured speeds add up before that.
 */
export const DRIFT_LIMIT = 100_000;

/** Angle that a star covers on our sky, arcseconds per year. */
export const skyMotion = ({ motion }: NearbyStar): number => Math.hypot(...motion) / 1000;

/** Speed across the line of sight, km/s. */
export const sidewaysSpeed = (star: NearbyStar): number =>
  (Math.hypot(...star.motion) * RADIANS_PER_MAS * starDistanceKm(star)) / SECONDS_PER_YEAR;

const byId = new Map(stars.map((star) => [star.id, star]));

/**
 * How a star moves past the Sun, km per year on ecliptic axes. Where our list has no speed towards or
 * away from us, only the motion across the sky counts.
 */
export function driftVelocity(star: NearbyStar): Vec3 {
  const leader = star.with && byId.get(star.with);
  if (leader) return driftVelocity(leader);
  const { away, east, north } = skyAxes(star);
  const distance = starDistanceKm(star);
  const velocity: Vec3 = [0, 0, 0];
  addScaled(velocity, velocity, east, distance * star.motion[0] * RADIANS_PER_MAS);
  addScaled(velocity, velocity, north, distance * star.motion[1] * RADIANS_PER_MAS);
  return addScaled(velocity, velocity, away, (star.radial ?? 0) * SECONDS_PER_YEAR);
}

/** Stars that only move sideways here, because our list has no speed towards or away from us. */
export const sidewaysOnly = stars.filter((star) => star.radial === null && !star.with).length;

export interface Pass {
  star: NearbyStar;
  /** Years from J2000. Negative in the past. */
  years: number;
  /** Closest distance to the Sun, km. */
  distance: number;
}

/** When a star is closest to the Sun, on a straight line. Null without a full measured motion. */
export function closestPass(star: NearbyStar): Pass | null {
  if (star.radial === null && !star.with) return null;
  const position = starPosition(star, 0);
  const velocity = driftVelocity(star);
  const years = -dot(position, velocity) / dot(velocity, velocity);
  return { star, years, distance: length(addScaled(position, position, velocity, years)) };
}

/** The stars that come closest within the reach of straight lines, in order of time. */
export const closePasses = (within: number): Pass[] =>
  stars
    .map(closestPass)
    .filter((pass) => pass !== null)
    .filter(({ years, distance }) => Math.abs(years) < DRIFT_LIMIT && distance < within)
    .sort((a, b) => a.years - b.years);
