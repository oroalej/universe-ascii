import { chanceAt } from '@/core/math/noise.ts';

/**
 * The ground where Eagle came down, in m to the east and north of its middle. Craters: NASA SP-214, Apollo 11
 * Preliminary Science Report, chapter 3, and the IAU gazetteer for the direction of West crater. Boulders: Apollo 11
 * Photogrammetry in the Apollo Lunar Surface Journal. All other rocks are made up, after what SP-214 says about where
 * they are and how large.
 */

type Place = readonly [east: number, north: number];

export interface Crater {
  place: Place;
  radius: number;
  depth: number;
  /** Only the named ones get a name on the screen. */
  name?: string;
}

const WEST: Crater = { name: 'West crater', place: [510, -50], radius: 90, depth: 30 };
const LITTLE_WEST: Crater = {
  ...{ name: 'Little West crater', place: [60, 0], radius: 16.5, depth: 4 },
};

export const craters: readonly Crater[] = [
  WEST,
  LITTLE_WEST,
  // Two that overlap, 15 m long together.
  { name: 'Double crater', place: [-17, -11], radius: 4.4, depth: 1 },
  { place: [-23.5, -13.5], radius: 3.7, depth: 0.9 },
  { place: [4, 29], radius: 4, depth: 0.8 },
  { place: [-30, -36], radius: 11, depth: 1 },
];

/** Around Eagle the ground is level, up to this many m away. */
export const LEVEL = 45;

export interface Rock {
  place: Place;
  /** Its longest side, m. */
  size: number;
  /** Its height as a share of that. */
  high: number;
}

/** Distance in m, direction in degrees from north over east, length and height in m. */
const measured = [
  [92, 318, 1.5, 1.5],
  [92, 322, 1.5, 1],
  [80, 311, 1.5, 1],
  [56, 325, 1, 0.5],
  [64, 306, 0.5, 0.5],
  [71, 316, 0.8, 0.5],
  [72, 319, 0.8, 0.5],
  [93, 304, 1, 0.5],
  [103, 313, 1, 0.5],
  [93, 330, 1, 0.5],
  // Boulder f, 10 m to the west of the television camera.
  [31, 313, 0.5, 0.4],
] as const;

/** Few are large: the number of rocks above a size falls with a power of it. */
const sizeOf = (chance: number, least: number, most: number): number =>
  Math.min(most, least * Math.max(chance, 1e-4) ** (-1 / 2.4));

/** Rocks around a crater, more of them close to its rim. */
function thrownOut(
  { place, radius }: Crater,
  [count, least, most]: readonly [count: number, least: number, most: number],
  key: number,
): Rock[] {
  return Array.from({ length: count }, (_, i) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((which) => chanceAt(i, key, which));
    // Its rays go west to both sides of Eagle, which came down in between, on ground with few blocks.
    const ray = i % 3 === 0 ? [1.42, 1.62, 0.35, 1.1, 1.85][i % 5] * Math.PI * -1 : 2 * Math.PI * a;
    const turn = i % 3 === 0 ? ray + 0.16 * (a - 0.5) : ray;
    const far = radius * (i % 7 === 0 ? 0.95 * Math.sqrt(b) : 0.92 + 2.8 * b ** 2.2);
    return {
      place: [place[0] + Math.sin(turn) * far, place[1] + Math.cos(turn) * far] as const,
      size: sizeOf(c, least, most),
      high: 0.45 + 0.4 * d,
    };
  });
}

export const rocks: readonly Rock[] = [
  ...measured.map(([far, bearing, size, high]) => {
    const turn = (bearing * Math.PI) / 180;
    return {
      ...{ place: [Math.sin(turn) * far, Math.cos(turn) * far] as const, size },
      high: high / size,
    };
  }),
  // Blocks up to 5 m wide lie on its rim, and others reach 250 m from there.
  ...thrownOut(WEST, [900, 0.7, 5], 1),
  ...thrownOut(LITTLE_WEST, [150, 0.18, 0.9], 2),
  // Small ones all around.
  ...Array.from({ length: 420 }, (_, i) => {
    const [a, b, c, d] = [0, 1, 2, 3].map((which) => chanceAt(i, 3, which));
    const far = 5.5 + 85 * b ** 1.3;
    return {
      place: [Math.sin(2 * Math.PI * a) * far, Math.cos(2 * Math.PI * a) * far] as const,
      ...{ size: sizeOf(c, 0.1, 0.8), high: 0.4 + 0.4 * d },
    };
  }),
];
