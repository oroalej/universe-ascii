import { BufferAttribute, BufferGeometry } from 'three';
import { DEG } from '@/core/constants.ts';
import type { Triple } from '@/scene/parts/craft.ts';

/**
 * The outside of the lunar Starship as a surface: where a place on it is, and pieces that lie on it. x counts from the
 * lower edge of its skirt, m. Angles go around it in degrees from the side with the lift, which is +z, to the right as
 * somebody sees it who looks at the lift from outside, which is -y.
 */

/** Half its width at some distances from the tip of its nose, m, measured in NASA's picture of November 2024. */
const NOSE: readonly (readonly [fromTip: number, radius: number])[] = [
  [0, 0],
  [0.06, 0.2],
  [0.29, 0.5],
  [0.75, 0.86],
  [1.2, 1.15],
  [1.65, 1.4],
  [2.6, 1.88],
  [4, 2.5],
  [4.9, 2.86],
  [5.8, 3.2],
  [6.8, 3.53],
  [7.7, 3.79],
  [8.6, 4.03],
  [9.5, 4.24],
  [10.4, 4.39],
  [11.4, 4.48],
  [12.2, 4.5],
];
export const RADIUS = 4.5;
/** SpaceX: 52.1 m. The same as `STARSHIP.ship`. */
const TIP = 52.1;
/** Where the straight part ends. */
export const SHOULDER = TIP - NOSE[NOSE.length - 1][0];

/** Half the width of the hull at a height. */
export function radiusAt(x: number): number {
  const down = TIP - x;
  const next = NOSE.findIndex(([d]) => d > down);
  if (next === -1) return RADIUS;
  if (next === 0) return 0;
  const [[d0, r0], [d1, r1]] = [NOSE[next - 1], NOSE[next]];
  return r0 + ((down - d0) / (d1 - d0)) * (r1 - r0);
}

/** Heights at which the nose has its corners, between two others, from below. */
export const noseHeights = (from: number, to: number): number[] =>
  NOSE.map(([down]) => TIP - down)
    .filter((x) => x > from + 0.02 && x < to - 0.02)
    .reverse();

/** A place on the hull, or as far outside of it as `out`, m. */
export const onHull = (x: number, angle: number, out = 0): Triple => {
  const r = radiusAt(x) + out;
  return [x, -r * Math.sin(angle * DEG), r * Math.cos(angle * DEG)];
};

/** Always the same number from 0 to 1 for a pair of numbers. */
export const chance = (a: number, b: number): number => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Triangles with a colour and a direction for each corner, before they become a geometry. */
export class Skin {
  private readonly places: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];

  /** Four corners against the clock, as seen from outside. */
  quad(
    corners: readonly [Triple, Triple, Triple, Triple],
    normals: readonly [Triple, Triple, Triple, Triple],
    colors: readonly [Triple, Triple, Triple, Triple],
  ): void {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.places.push(...corners[i]);
      this.normals.push(...normals[i]);
      this.colors.push(...colors[i]);
    }
  }

  done(): BufferGeometry {
    const geometry = new BufferGeometry();
    const list = (values: number[]) => new BufferAttribute(new Float32Array(values), 3);
    geometry.setAttribute('position', list(this.places));
    geometry.setAttribute('normal', list(this.normals));
    geometry.setAttribute('color', list(this.colors));
    return geometry;
  }
}

/** Away from the hull at a place, turned a little by `lean` around the hull and `tip` up. */
function outwards(x: number, angle: number, lean = 0, tip = 0): Triple {
  const slope = (radiusAt(x + 0.2) - radiusAt(x - 0.2)) / 0.4 - tip;
  const long = Math.hypot(1, slope);
  const a = (angle + lean) * DEG;
  return [-slope / long, -Math.sin(a) / long, Math.cos(a) / long];
}

type Edge = number | ((angle: number) => number);
const at = (edge: Edge, angle: number): number => (typeof edge === 'number' ? edge : edge(angle));

export interface Patch {
  /** Angles of its columns. */
  angles: readonly number[];
  low: Edge;
  high: Edge;
  rows?: number;
  /** How far outside of the hull it lies, m. Below 0 it is the floor of a hollow. */
  out?: number;
  /** One colour, or one for a height from 0 to 1 and a place across it from 0 to 1. */
  color: Triple | ((up: number, across: number) => Triple);
  /** How much its middle is turned away, degrees, so that sheets of metal catch the light one by one. */
  lean?: number;
  tip?: number;
}

/** Angles from one to another in even steps that are no longer than `step` degrees. */
export function steps(from: number, to: number, step = 5): number[] {
  const count = Math.max(1, Math.ceil((to - from) / step - 1e-6));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

/** Adds a piece that lies on the hull between two heights. */
export function lay(skin: Skin, patch: Patch): void {
  const { angles, low, high, rows = 1, out = 0.03, color, lean = 0, tip = 0 } = patch;
  const last = angles.length - 1;
  const paintAt = (up: number, i: number): Triple =>
    typeof color === 'function' ? color(up, i / last) : color;
  const corner = (row: number, i: number) => {
    const angle = angles[i];
    const up = row / rows;
    const x = at(low, angle) + (at(high, angle) - at(low, angle)) * up;
    return {
      place: onHull(x, angle, out),
      normal: outwards(x, angle, lean, tip),
      color: paintAt(up, i),
    };
  };
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < last; i++) {
      const four = [corner(row, i), corner(row, i + 1), corner(row + 1, i + 1), corner(row + 1, i)];
      const pick = <K extends 'place' | 'normal' | 'color'>(key: K) =>
        four.map((one) => one[key]) as [Triple, Triple, Triple, Triple];
      skin.quad(pick('place'), pick('normal'), pick('color'));
    }
  }
}

/** One piece on the hull. */
export function patch(options: Patch): BufferGeometry {
  const skin = new Skin();
  lay(skin, options);
  return skin.done();
}

/** Degrees around the hull that are so many m wide at a height. */
export const degrees = (width: number, x = 20): number => width / radiusAt(x) / DEG;

/** A rectangle with round corners on the hull: its middle, its size and the radius of its corners, m. */
export function rounded(
  x: number,
  angle: number,
  [high, wide]: readonly [number, number],
  corner: number,
  color: Patch['color'],
  out = 0.03,
): Patch {
  const half = degrees(wide, x) / 2;
  const turn = Math.min(half, degrees(corner, x));
  const bend = [0, 0.12, 0.35, 0.65, 1].map((s) => s * turn);
  const inner = steps(-half + turn, half - turn, 5).slice(1, -1);
  const angles = [
    ...bend.map((a) => -half + a),
    ...inner,
    ...bend.toReversed().map((a) => half - a),
  ].filter((a, i, all) => i === 0 || a - all[i - 1] > 1e-4);
  const edge = (a: number): number => {
    const beyond = Math.max(0, Math.abs(a - angle) - (half - turn)) / turn;
    return high / 2 - corner * (1 - Math.sqrt(Math.max(0, 1 - beyond ** 2)));
  };
  return {
    angles: angles.map((a) => a + angle),
    low: (a) => x - edge(a),
    high: (a) => x + edge(a),
    ...{ color, out },
  };
}

/** The outline of a rectangle on the hull, as four thin lines. */
export function outline(
  x: number,
  angle: number,
  [high, wide]: readonly [number, number],
  line: number,
  color: Triple,
  out = 0.03,
): Patch[] {
  const half = degrees(wide, x) / 2;
  const thin = degrees(line, x);
  const across = steps(angle - half, angle + half, 6);
  return [
    ...[x - high / 2, x + high / 2 - line].map((low) => ({
      ...{ angles: across, low, high: low + line, color, out },
    })),
    ...[angle - half, angle + half - thin].map((a) => ({
      ...{ angles: [a, a + thin], low: x - high / 2, high: x + high / 2, color, out },
    })),
  ];
}

/** A straight stroke on the hull between two places, each as [m to the right of a line down the hull, height]. */
export function stroke(
  skin: Skin,
  angle: number,
  from: readonly [number, number],
  to: readonly [number, number],
  width: number,
  color: Triple,
  out = 0.05,
): void {
  // In short pieces, so that it follows the hull.
  const count = Math.max(1, Math.ceil(Math.abs(to[0] - from[0]) / 0.4));
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const across = ((to[1] - from[1]) / long) * (width / 2);
  const up = ((from[0] - to[0]) / long) * (width / 2);
  const place = (s: number, side: number) => {
    const x = from[1] + (to[1] - from[1]) * s + side * up;
    const turned = angle + degrees(from[0] + (to[0] - from[0]) * s + side * across, x);
    return { corner: onHull(x, turned, out), normal: outwards(x, turned) };
  };
  for (let i = 0; i < count; i++) {
    const [a, b] = [i / count, (i + 1) / count];
    // Against the clock: up along its right side, and back along its left side.
    const four = [place(a, 1), place(b, 1), place(b, -1), place(a, -1)];
    skin.quad(
      four.map(({ corner }) => corner) as [Triple, Triple, Triple, Triple],
      four.map(({ normal }) => normal) as [Triple, Triple, Triple, Triple],
      [color, color, color, color],
    );
  }
}
