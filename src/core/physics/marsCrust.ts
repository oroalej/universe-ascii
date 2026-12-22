import { DEG, TAU } from '@/core/constants.ts';
import { direction } from '@/core/math/frames.ts';
import { normalize, type Vec3 } from '@/core/math/vec3.ts';
import type { FieldLine } from '@/core/physics/magneticField.ts';

/**
 * Mars lost its global field about four billion years ago, but parts of the old ground in the south
 * are still magnetic, in stripes from east to west. The strongest lie in Terra Cimmeria and Terra
 * Sirenum, around 180 degrees of longitude from the equator to the pole: NASA/JPL PIA02819, Connerney
 * et al. 2001, GRL 28, 4015. Where a single loop stands is made up.
 */
const STRIPES = 7;
const FIRST_STRIPE = -14;
const APART = 9;
const LOOPS = 13;
const POINTS = 25;

const chance = (a: number, b: number): number => {
  const value = Math.sin(a * 12.9898 + b * 78.233) * 43_758.5453;
  return value - Math.floor(value);
};

/** Loops between neighbouring stripes, which point in and out in turn. Lengths are in Mars radii. */
export function* crustLines(): Generator<FieldLine, void, void> {
  for (let stripe = 0; stripe < STRIPES; stripe++) {
    const latitude = FIRST_STRIPE - stripe * APART;
    for (let i = 0; i < LOOPS; i++) {
      const longitude =
        180 + (((i + chance(stripe, i)) / LOOPS - 0.5) * 84) / Math.cos(latitude * DEG) ** 0.5;
      const from = direction(longitude, latitude + 2 * chance(i, stripe));
      const to = direction(longitude + 5 * (chance(i, stripe + 9) - 0.5), latitude - APART);
      const [start, end] = stripe % 2 === 0 ? [from, to] : [to, from];
      const top = 0.05 + 0.09 * chance(i + 5, stripe);
      const points = new Float32Array(POINTS * 3);
      for (let j = 0; j < POINTS; j++) {
        const part = j / (POINTS - 1);
        const middle = start.map((value, axis) => value + (end[axis] - value) * part) as Vec3;
        const height = 1 + top * Math.sin((TAU / 2) * part);
        points.set(
          normalize(middle, middle).map((value) => value * height),
          j * 3,
        );
      }
      yield { points, length: POINTS };
    }
  }
}
