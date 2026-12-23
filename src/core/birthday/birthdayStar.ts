import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { stars, type NearbyStar } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm } from '@/core/stars/position.ts';

/** A star is close enough when its light is at most this many years older or younger than somebody. */
const CLOSE = 0.6;

/** The star whose light of today left it closest to the day somebody was born. Null when none is near. */
export function birthdayStar(
  born: number,
  now: number,
): { star: NearbyStar; lightYears: number } | null {
  const age = (now - born) / DAYS_PER_JULIAN_YEAR;
  let best: { star: NearbyStar; lightYears: number; off: number } | null = null;
  for (const star of stars) {
    const lightYears = starDistanceKm(star) / LIGHT_YEAR_KM;
    // One with planets is the better present.
    const off = Math.abs(lightYears - age) + (star.planets?.length ? 0 : CLOSE / 3);
    if (off < (best?.off ?? CLOSE)) best = { star, lightYears, off };
  }
  return best && { star: best.star, lightYears: best.lightYears };
}
