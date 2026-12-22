import { DEG, TAU } from '@/core/constants.ts';
import { cross, dot, normalize, type Vec3 } from '@/core/math/vec3.ts';

/**
 * Where auroras are. They form rings around both magnetic poles, on the night side further from the
 * pole, and the rings widen when the Earth's magnetic field is disturbed.
 *
 * Ring edges: the model of Starkov (1994) in the form of Sigernes et al. 2011, J. Space Weather
 * Space Clim. 1, A03. How disturbed the field is, is given by the index Kp, from 0 to 9.
 */

/** Edges as angles from the magnetic pole, degrees. */
export interface OvalEdges {
  /** Side facing the pole. */
  inner: number;
  outer: number;
  /** Outer edge of the faint, even glow around the bright part. */
  glow: number;
}

/**
 * Rows b0 to b3 for each coefficient A0, A1, A2, A3, alpha1, alpha2, alpha3, whose value is a
 * polynomial in the logarithm of the index AL. Table 1 of Sigernes et al.
 */
const INNER = [
  [-0.07, 24.54, -12.53, 2.15],
  [-10.06, 19.83, -9.33, 1.24],
  [-4.44, 7.47, -3.01, 0.25],
  [-3.77, 7.9, -4.73, 0.91],
  [-6.61, 10.17, -5.8, 1.19],
  [6.37, -1.1, 0.34, -0.38],
  [-4.48, 10.16, -5.87, 0.98],
];
const OUTER = [
  [1.61, 23.21, -10.97, 2.03],
  [-9.59, 17.78, -7.2, 0.96],
  [-12.07, 17.49, -7.96, 1.15],
  [-6.56, 11.44, -6.73, 1.31],
  [-2.22, 1.5, -0.58, 0.08],
  [-23.98, 42.79, -26.96, 5.56],
  [-20.07, 36.67, -24.2, 5.11],
];
const GLOW = [
  [3.44, 29.77, -16.38, 3.35],
  [-2.41, 7.89, -4.32, 0.87],
  [-0.74, 3.94, -3.09, 0.72],
  [-2.12, 3.24, -1.67, 0.31],
  [-1.68, -2.48, 1.58, -0.28],
  [8.69, -20.73, 13.03, -2.14],
  [8.61, -5.34, -1.36, 0.76],
];

/** Strength of the electric current in the ring, nT, for a level of disturbance. Same source, eq. 1. */
const currentIndex = (kp: number): number => 18 + kp * (-12.3 + kp * (27.2 - 2 * kp));

function edge(table: readonly number[][], kp: number, hours: number): number {
  const x = Math.log10(Math.abs(currentIndex(kp)));
  const [a0, a1, a2, a3, b1, b2, b3] = table.map((b) => b[0] + x * (b[1] + x * (b[2] + x * b[3])));
  const wave = (size: number, times: number, shift: number) =>
    size * Math.cos(15 * DEG * (times * hours + shift));
  return a0 + wave(a1, 1, b1) + wave(a2, 2, b2) + wave(a3, 3, b3);
}

/**
 * Usual distance from the pole to the outer edge at midnight, degrees: 66 degrees of magnetic
 * latitude for Kp 0, down to 48 for Kp 9 (NOAA Space Weather Prediction Center, "Tips on viewing
 * the aurora").
 */
const usualReach = (kp: number): number => 24 + 2 * kp;

/**
 * @param kp from 0 to 9
 * @param hours magnetic local time: 12 on the side of the Sun, 0 opposite
 */
export function ovalEdges(kp: number, hours: number): OvalEdges {
  // The model was not made for the strongest storms and stops growing. Follow NOAA from there.
  const missing = Math.max(0, usualReach(kp) - edge(GLOW, kp, 0));
  const push = missing * (0.5 + 0.5 * Math.cos(15 * DEG * hours));
  return {
    inner: edge(INNER, kp, hours),
    outer: edge(OUTER, kp, hours) + push,
    glow: edge(GLOW, kp, hours) + push,
  };
}

/** Lowest magnetic latitude of the ring, degrees. */
export const auroraReach = (kp: number): number => 90 - ovalEdges(kp, 0).glow;

/** The middle of all values from 1957 to 2025, used where nothing was measured. */
export const TYPICAL_KP = 2;

export interface AuroraIndex {
  /** Years of the magnetic maps, evenly spaced. */
  epochs: number[];
  /** Every map: rows from the south to the north pole, columns eastwards from Greenwich. */
  rows: number;
  columns: number;
  /** First terms g10, g11, h11 of the Earth's field in each epoch. */
  dipoles: [number, number, number][];
  activity: { start: string; count: number };
}

const PERIODS_PER_DAY = 8;

/** The record of Kp, in thirds, one value for every three hours. */
export class ActivityRecord {
  readonly start: number;
  private readonly thirds: Uint8Array;

  /** @param start TDB days of the beginning of the first period */
  constructor(start: number, thirds: Uint8Array) {
    this.start = start;
    this.thirds = thirds;
  }

  get end(): number {
    return this.start + this.thirds.length / PERIODS_PER_DAY;
  }

  /** The published value for the three hours around a date, or null outside the record. */
  kpAt(tdb: number): number | null {
    // A minute of tolerance, so that TDB and UTC agree on where a period begins.
    const period = Math.floor((tdb - this.start) * PERIODS_PER_DAY + 1e-6);
    return period in this.thirds ? this.thirds[period] / 3 : null;
  }

  /** The same without steps, for drawing. */
  smoothKpAt(tdb: number): number | null {
    const at = (tdb - this.start) * PERIODS_PER_DAY - 0.5;
    const period = Math.floor(at);
    const before = this.thirds[period];
    const after = this.thirds[period + 1];
    if (before === undefined || after === undefined) return this.kpAt(tdb);
    return (before + (after - before) * (at - period)) / 3;
  }
}

/** Names that NOAA gives to the levels of Kp. */
export function stormName(kp: number): string {
  const level = Math.round(kp * 3) / 3;
  if (level >= 9) return 'extreme storm';
  if (level >= 8) return 'severe storm';
  if (level >= 7) return 'strong storm';
  if (level >= 6) return 'moderate storm';
  if (level >= 5) return 'minor storm';
  if (level >= 4) return 'active';
  return level >= 3 ? 'unsettled' : 'quiet';
}

/**
 * Magnetic longitude that faces the Sun, radians. Magnetic local time is counted from there.
 * @param toSun direction of the Sun on Earth-fixed axes
 */
export function sunMagneticLongitude(
  [g10, g11, h11]: readonly [number, number, number],
  toSun: Readonly<Vec3>,
): number {
  const pole = normalize([0, 0, 0], [-g11, -h11, -g10]);
  const y = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], pole));
  const x = cross([0, 0, 0], y, pole);
  return (Math.atan2(dot(toSun, y), dot(toSun, x)) + TAU) % TAU;
}
