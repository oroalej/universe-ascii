import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { StateVector } from '@/core/ephemeris/types.ts';
import { addScaled, scale } from '@/core/math/vec3.ts';
import { indexAt } from '@/core/stories/stages.ts';
import { jdToTdb } from '@/core/time/scales.ts';

/**
 * The first eight hours of New Horizons after its last engine stopped, before the data for its long way begins:
 * JPL Horizons, 23 December 2026, relative to the middle of the Earth on ecliptic axes, km and km/s.
 */
const POINTS: readonly (readonly [
  jd: number,
  ...position: [number, number, number],
  ...velocity: [number, number, number],
])[] = [
  [2453755.34, -24957.444, -8060.523, -5083.431, -11.8673, -6.814805, 0.559325],
  [2453755.38125, -65666.793, -31740.288, -2862.796, -11.198341, -6.546089, 0.643066],
  [2453755.4225, -105274.437, -54919.741, -561.817, -11.052071, -6.472549, 0.646669],
  [2453755.46375, -144536.999, -77920.696, 1742.82, -10.987806, -6.438359, 0.646456],
  [2453755.505, -183627.83, -100828.915, 4045.689, -10.951668, -6.418527, 0.645828],
  [2453755.54625, -222615.645, -123679.869, 6346.342, -10.928541, -6.405483, 0.645235],
  [2453755.5875, -261534.784, -146491.545, 8645.027, -10.912493, -6.396146, 0.644725],
  [2453755.62875, -300404.891, -169274.209, 10942.022, -10.900693, -6.389031, 0.644282],
  [2453755.67, -339238.084, -192034.249, 13237.558, -10.891581, -6.383357, 0.643907],
];
const TIMES = POINTS.map(([jd]) => jdToTdb(jd));
export const LAUNCH_DATA = { from: TIMES[0], to: TIMES[TIMES.length - 1] };

/** A smooth way from one state to another, which fits both speeds. Times in days. */
export function glideBetween(
  [from, a]: readonly [tdb: number, state: Readonly<StateVector>],
  [to, b]: readonly [tdb: number, state: Readonly<StateVector>],
  tdb: number,
  out: StateVector,
): void {
  const width = (to - from) * SECONDS_PER_DAY;
  const t = (tdb - from) / (to - from);
  const [t2, t3] = [t * t, t * t * t];
  scale(out.position, a.position, 2 * t3 - 3 * t2 + 1);
  addScaled(out.position, out.position, a.velocity, width * (t3 - 2 * t2 + t));
  addScaled(out.position, out.position, b.position, 3 * t2 - 2 * t3);
  addScaled(out.position, out.position, b.velocity, width * (t3 - t2));
  const steep = (6 * (t2 - t)) / width;
  const { velocity } = out;
  for (let i = 0; i < 3; i++) {
    velocity[i] =
      steep * (a.position[i] - b.position[i]) +
      (3 * t2 - 4 * t + 1) * a.velocity[i] +
      (3 * t2 - 2 * t) * b.velocity[i];
  }
}

const stateOf = (i: number): StateVector => {
  const [, x, y, z, u, v, w] = POINTS[i];
  return { position: [x, y, z], velocity: [u, v, w] };
};
/** Where New Horizons was from the Earth, on ecliptic axes. Dates before the first point are carried back. */
export function afterLaunch(tdb: number, out: StateVector): void {
  const i = Math.min(TIMES.length - 2, indexAt(TIMES, tdb));
  glideBetween([TIMES[i], stateOf(i)], [TIMES[i + 1], stateOf(i + 1)], tdb, out);
}
export const lastOfLaunch = (): StateVector => stateOf(POINTS.length - 1);
