import { DISC } from '@/core/galaxy/structure.ts';
import {
  BAR_TURNING,
  circularSpeedSquared,
  KMS,
  pullDown,
  SUN_GALACTIC_RADIUS_KPC,
} from '@/core/physics/galacticOrbit.ts';

/**
 * How the parts of the Milky Way go around, in radians per million years along the rotation.
 *
 * The bar and the arms are patterns that keep their shape and turn as a whole. The stars do not:
 * they go around at their own speeds, faster near the centre, and pass through the patterns.
 */
export const TURNING = {
  /** Khalil et al. 2025, arXiv 2411.12800. */
  bar: BAR_TURNING * KMS,
  /**
   * 28.2 ± 2.1 km/s per kpc, the same for all arms: Dias et al. 2019, MNRAS 486, 5726, from open star
   * clusters. It is disputed. Castro-Ginard et al. 2021, A&A 652, A162, find 18 to 50, slower further
   * out, so that arms would wind up and be replaced within a lap. Nobody knows into which shape.
   */
  arms: 28.2 * KMS,
  /** The bend at the edge: 4.86 km/s per kpc, from the Cepheids of `warpAt`, arXiv 2507.06494. */
  warp: 4.86 * KMS,
} as const;

/** Turns a place in the plane around the centre, along the rotation. */
export function turned(x: number, y: number, angle: number): [x: number, y: number] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos + y * sin, y * cos - x * sin];
}

/** Closer to the centre than this the table of speeds ends, and stars go around together, kpc. */
const INNERMOST = 0.8;

/** Rate of a circular orbit, radians per million years. */
export function orbitRate(radius: number): number {
  const r = Math.max(INNERMOST, radius);
  return (Math.sqrt(circularSpeedSquared(r)) / r) * KMS;
}

/** Rate at which a star swings in and out around its circle: Binney & Tremaine 2008, eq. 3.80. */
export function swingRate(radius: number): number {
  const r = Math.max(INNERMOST, radius);
  const step = 0.05;
  const slope = (circularSpeedSquared(r + step) - circularSpeedSquared(r - step)) / step;
  return Math.sqrt(slope / (2 * r) + (2 * circularSpeedSquared(r)) / r ** 2) * KMS;
}

/** Rate at which a star that rises to `height` bobs up and down through the disc. */
export function bobRate(radius: number, height: number): number {
  const z = Math.max(0.02, Math.abs(height));
  return Math.sqrt(pullDown(radius, z) / z) * KMS;
}

/**
 * Spread of the speeds towards and away from the centre near the Sun [km/s], and the length over
 * which it falls further out [kpc]: Robin et al. 2022, A&A 667, A98, table 2, for stars of the thin
 * disc that are four billion years old, and for the thick disc.
 */
export const SPREAD = {
  thin: { speed: 31.27, length: 8.357 },
  thick: { speed: 54.66, length: 5.986 },
} as const;

/** Typical distance that a star swings in and out, kpc. */
export function swingSize(radius: number, layer: keyof typeof SPREAD): number {
  const { speed, length } = SPREAD[layer];
  const there = speed * Math.exp((SUN_GALACTIC_RADIUS_KPC - radius) / length) * KMS;
  return there / swingRate(Math.min(radius, DISC.edge));
}

/**
 * Lifetimes in millions of years: massive stars live 2.5 to 50, and the glowing clouds around groups
 * of them last about 20. Crowther 2013, MNRAS 428, 1927.
 */
export const LIFETIMES = { young: 25, nebula: 20 } as const;
