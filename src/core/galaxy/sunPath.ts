import type { Vec3 } from '@/core/math/vec3.ts';
import { cubicThrough } from '@/core/stories/smoothWay.ts';
import { sunGalacticPath } from '@/core/physics/galacticOrbit.ts';

/** How far the Sun's path is known, each way, millions of years. */
export const SUN_PATH_MYR = 450;
const POINTS = 1801;
/** The last two laps, newest first. */
export const sunPath = sunGalacticPath(-SUN_PATH_MYR, POINTS);
/** The same and the next two laps, oldest first. */
export const wholeSunPath = [
  ...sunPath.toReversed(),
  ...sunGalacticPath(SUN_PATH_MYR, POINTS).slice(1),
];

/** Where the Sun is in the Galaxy, kpc, at a time in millions of years from today. */
export function sunPlaceAt(myr: number): Vec3 {
  const at = (myr / SUN_PATH_MYR) * (POINTS - 1);
  return cubicThrough((i) => wholeSunPath[i].position, wholeSunPath.length, at, POINTS - 1);
}
