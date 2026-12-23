import { chanceAt } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Two places on 67P where a mission ended. Philae lay on its side in the shadow of a cliff at Abydos (ESA, "Philae
 * found!", 2016), and Rosetta came down at Sais. The places follow from the paths, and the slope of the ground from the
 * measured shape. The rocks are made up: there are as many of each size as Lucchetti et al. 2016 counted at Abydos.
 */
export interface CometSite {
  /** On the axes of the comet, km. */
  place: Readonly<Vec3>;
  /** Straight up from the ground, and where the Sun was, on the same axes. */
  normal: Readonly<Vec3>;
  sun: Readonly<Vec3>;
  /** How far the ground is below that place, m. */
  below: number;
}

export const abydos: CometSite = {
  place: [2.4388, -0.0681, -0.3446],
  normal: [0.9521, -0.19134, -0.23854],
  sun: [0.659, -0.447, 0.605],
  below: 0.7,
};

export const sais: CometSite = {
  place: [1.3608, -1.0628, 1.0652],
  normal: [-0.00069, -0.05244, 0.99862],
  sun: [0.93, -0.109, 0.352],
  below: 3.6,
};

/** One block, in m: towards the Sun along the ground, to the left of that, and up from the ground. */
export interface Block {
  at: Readonly<Vec3>;
  size: Readonly<Vec3>;
}

/** Few are large: the number of boulders above a size falls with its power of -4.0. */
const sizeOf = (chance: number, least: number, most: number): number =>
  Math.min(most, least * Math.max(chance, 1e-5) ** (-1 / 4));

/** Rocks on level ground around a place, with fewer of them further away. */
function scattered(
  key: number,
  count: number,
  [from, to]: readonly [number, number],
  [least, most]: readonly [number, number],
): Block[] {
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((which) => chanceAt(i, key, which));
    const far = from + (to - from) * b ** 1.5;
    const size = sizeOf(c, least, most);
    const high = size * (0.5 + 0.4 * d);
    return {
      at: [Math.cos(2 * Math.PI * a) * far, Math.sin(2 * Math.PI * a) * far, 0.28 * high],
      size: [size, size * (0.65 + 0.35 * d), high],
    };
  });
}

/** The cliff between Philae and the Sun: layers of broken blocks that lean over it. */
const cliff: readonly Block[] = Array.from({ length: 8 * 13 }, (_, i) => {
  const [row, column] = [Math.floor(i / 13), i % 13];
  const [a, b, c] = [0, 1, 2].map((which) => chanceAt(i, 60, which));
  const left = (column - 6 + (row % 2) * 0.5) * 2.3 + 0.9 * (a - 0.5);
  // Highest in the middle, and in front of Philae there is a hollow.
  const top = 7.5 - 0.035 * left * left;
  const up = 0.4 + row * 1.05;
  if (up > top) return { at: [9 + 2 * b, left, 0.3], size: [2, 2.4, 1.4] };
  const back = 2.6 + 0.025 * left * left - 0.16 * row + 1.1 * b;
  return {
    at: [back + 1.4, left, up],
    size: [3.4 + 1.6 * c, 2.7 + 1.1 * a, 1.25 + 0.7 * b],
  };
});

export const abydosRocks: readonly Block[] = [
  ...cliff,
  // It is stuck between these.
  { at: [0.5, 1.9, 0.5], size: [1.9, 1.3, 1.7] },
  { at: [0.2, -1.95, 0.35], size: [1.5, 1.4, 1.2] },
  { at: [1.7, 0.4, 0.3], size: [1.6, 2.2, 1.1] },
  { at: [-1.2, 2.6, 0.2], size: [1, 0.9, 0.7] },
  ...scattered(61, 260, [1.9, 26], [0.12, 1.5]),
  ...scattered(62, 150, [9, 58], [0.8, 6]),
];

export const saisRocks: readonly Block[] = scattered(63, 620, [7, 92], [0.5, 9]);
