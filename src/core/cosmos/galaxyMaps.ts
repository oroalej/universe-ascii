import { DEG, TAU } from '@/core/constants.ts';
import { clouds, threads } from '@/core/math/noise.ts';

/**
 * Other galaxies from above, on a map that goes 1.2 times as far as the measured edge. How many arms
 * there are, how tightly they are wound and where rings are comes from measurements for the galaxies in
 * `galaxyLooks.ts`, and from the type of galaxy for all others. Clouds and gaps are an example.
 */
export interface GalaxyLook {
  seed: number;
  /** Clear arms; 0 for a disc without any, and more than 3 for one with many short ones. */
  arms: number;
  /** Angle between the arms and a circle, degrees. */
  pitch: number;
  /** Half the length of the bar, as a share of the radius of the galaxy. */
  bar: number;
  /** Radius of a ring in the same units; 0 for none. */
  ring: number;
  /** Half the width of that ring, where it is known. */
  ringWidth?: number;
  /** 0 for an even disc, 1 for a heap of clouds. */
  ragged: number;
  /** How many young stars there are, and how much dust. */
  young: number;
  dust: number;
}

/** The map goes this far from the middle to each side, in radii of the galaxy. */
export const MAP_REACH = 1.2;
/** Brightest value that a map can hold. */
export const MAP_FULLEST = 8;
/** Radii of a galaxy per scale length of its disc: Freeman 1970, ApJ 160, 811, for a usual disc. */
const LENGTHS = 3.2;
/** Where the disc of a map has a brightness of 1, as the Milky Way has at the Sun. */
const USUAL = 0.55;

const bell = (off: number): number => Math.exp(-0.5 * off * off);
const smooth = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** A picture as red, green, blue and cover from 0 to 255, and where a place on the map lies on it. */
export interface MapPicture {
  size: number;
  pixels: Uint8ClampedArray;
  /** From the axes of the map, in radii, to shares of the width and height of the picture. */
  toPicture: (x: number, y: number) => readonly [number, number];
}

/** A picture laid on the disc of a galaxy: red, green, blue and cover for every place. Works row by row. */
export function* layPicture(
  size: number,
  { pixels, size: width, toPicture }: MapPicture,
): Generator<void, Uint8Array> {
  const laid = new Uint8Array(size * size * 4);
  const place = (cell: number): number => ((cell + 0.5) / size - 0.5) * 2 * MAP_REACH;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [u, v] = toPicture(place(i), place(j));
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const pixel = 4 * (Math.floor(v * width) * width + Math.floor(u * width));
      for (let k = 0; k < 4; k++) laid[4 * (j * size + i) + k] = pixels[pixel + k];
    }
    yield;
  }
  return laid;
}

/** A map without what a picture on the disc shows in its place. */
export function clearUnder(
  map: Uint8Array,
  size: number,
  laid: Uint8Array,
  wide: number,
): Uint8Array {
  const values = map.slice();
  const step = wide / size;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const cell = Math.floor((j + 0.5) * step) * wide + Math.floor((i + 0.5) * step);
      // The map holds square roots.
      const left = Math.sqrt(1 - laid[4 * cell + 3] / 255);
      for (let k = 0; k < 4; k++) values[4 * (j * size + i) + k] *= left;
    }
  }
  return values;
}

/**
 * Old stars, young stars, glowing gas and dust for every place, as square roots from 0 to 255. Works row
 * by row, so that it can be spread over several frames.
 */
export function* drawOtherGalaxy(
  look: GalaxyLook,
  size: number,
): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const { seed, arms, pitch, bar, ring, ringWidth, ragged, young, dust } = look;
  const values = new Uint8Array(size * size * 4);
  const pack = (value: number): number =>
    Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, value / MAP_FULLEST))));
  const wound = 1 / Math.tan(pitch * DEG);
  const slope = Math.sin(pitch * DEG);
  const start = Math.max(0.12, bar);
  for (let row = 0; row < size; row++) {
    if (row % 4 === 0) yield;
    for (let column = 0; column < size; column++) {
      const x = ((column + 0.5) / size - 0.5) * 2 * MAP_REACH;
      const y = ((row + 0.5) / size - 0.5) * 2 * MAP_REACH;
      const r = Math.hypot(x, y);
      if (r > MAP_REACH) continue;
      const large = clouds(x * 2.3 + seed, y * 2.3, seed * 1.7);
      const small = clouds(x * 7 + seed, y * 7, seed * 0.7 + 9);
      const knots = clouds(x * 15, y * 15 + seed, seed * 2.1);
      const web = threads(x * 6.5 + seed, y * 6.5, seed);
      // Few galaxies are round: the outskirts are ragged, more so in small ones.
      const edge = smooth(1.17, 0.72, r * (1 + (0.25 + 0.6 * ragged) * (large - 0.5)));

      let arm = 0;
      let lane = 0;
      if (arms > 0 && r > start * 0.8) {
        const bend = 0.5 * (large - 0.5) + 0.22 * (small - 0.5);
        const phase = Math.atan2(y, x) + wound * Math.log(r / start) + bend * (1 + r);
        const within = ((((phase * arms) / TAU) % 1) + 1) % 1;
        const turn = Math.floor((((phase * arms) / TAU) % arms) + arms) % arms;
        // How far it is to the middle of the closest arm, across it.
        const off = ((within - 0.5) / arms) * TAU * r * slope;
        const width = 0.03 + 0.032 * r + 0.012 * (arms > 3 ? 1 : 0);
        // No two arms are alike.
        const strength = 0.72 + 0.28 * Math.sin(seed * 3.1 + turn * 2.4 + r * 4);
        const begins = smooth(start * 0.8, start * 1.15, r);
        arm = strength * begins * bell(off / width);
        lane = begins * bell((off + 1.35 * width) / (0.55 * width));
        if (arms > 3) arm *= smooth(0.3, 0.62, large + 0.3 * (small - 0.5));
      }
      if (ring > 0) {
        const width = ringWidth ?? 0.045 + 0.05 * small;
        const off = (r - ring * (1 + 0.14 * (large - 0.5))) / width;
        arm = Math.max(arm, bell(off));
        lane = Math.max(lane, bell(off + 0.9));
      }
      // The bar lies along x, with a dark lane on its leading side.
      const along = Math.abs(x) / Math.max(bar, 1e-3);
      const across = Math.abs(y + 0.03 * x) / Math.max(0.22 * bar, 1e-3);
      const beam = bar > 0 ? Math.exp(-((along ** 2.4 + across ** 2.2) ** 1.1)) : 0;
      const beamLane = bar > 0 ? bell((y - 0.16 * bar * Math.sign(x)) / (0.05 * bar)) : 0;

      const disc = Math.exp(-(r - USUAL) * LENGTHS) * edge;
      const heap = 1 + ragged * (2.2 * smooth(0.35, 0.75, large) - 1);
      const inside = arms > 0 ? smooth(start * 0.5, start * 1.2, r) : 1;
      const share = Math.exp(-(r - USUAL) * 1.7) * edge * young;
      const patchy = 0.25 + 1.9 * Math.max(0, small - 0.3);
      const spots = Math.max(arm, 0.55 * ragged * smooth(0.45, 0.75, large));
      const at = (row * size + column) * 4;
      values[at] = pack(disc * heap * (1 + 0.5 * arm) + 5 * beam);
      values[at + 1] = pack(share * inside * (0.06 + spots * patchy * 1.5));
      values[at + 2] = pack(share * (0.2 + 0.8 * inside) * spots * Math.max(0, knots - 0.57) * 9);
      values[at + 3] = pack(
        dust *
          edge *
          Math.exp(-(r - USUAL) * 2) *
          ((0.3 + 0.7 * inside) * (0.35 + 0.5 * small) +
            1.5 * lane * (0.3 + 1.2 * small) +
            1.1 * web * inside +
            1.2 * beamLane * smooth(1, 0.7, along) * smooth(0.1, 0.3, along)),
      );
    }
  }
  return values;
}
