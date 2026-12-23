import { TAU } from '@/core/constants.ts';

/**
 * Two bodies that circle each other, and what they do to something light that turns with them. Lengths are
 * in distances between the two and count from the heavier one. The x axis points to the lighter one, and y
 * the way that one moves. `mu` is the share of the lighter one in the mass of both.
 *
 * The points were found by Euler (L1 to L3) and Lagrange (L4 and L5). Formulas: Murray & Dermott 1999,
 * Solar System Dynamics, chapter 3.
 */
export const POINTS = ['L1', 'L2', 'L3', 'L4', 'L5'] as const;
export type PointId = (typeof POINTS)[number];
export type Flat = readonly [x: number, y: number];

/** Distance from a body at which its pull rules over that of the heavier one, to first order. */
export const hillRadius = (mu: number): number => Math.cbrt(mu / 3);

/** Largest share of the lighter body with which L4 and L5 still hold what is there: Gascheau 1843. */
export const STABLE_BELOW = (1 - Math.sqrt(23 / 27)) / 2;

/**
 * How far a place is from the level of L4 and L5, always 0 or more: the pull of both bodies and the
 * centrifugal force added up, in units of G times the whole mass over their distance. Something at rest
 * would roll down to where this is larger. Its lowest places, L4 and L5, are therefore the hilltops.
 */
export function depthAt(mu: number, x: number, y: number): number {
  const part = (r: number) => ((r - 1) ** 2 * (r + 2)) / (2 * r);
  return (1 - mu) * part(Math.hypot(x, y)) + mu * part(Math.hypot(x - 1, y));
}

/** The slope of `depthAt`. */
export function slopeAt(mu: number, x: number, y: number): [number, number] {
  const big = (1 - mu) * (1 - Math.hypot(x, y) ** -3);
  const small = mu * (1 - Math.hypot(x - 1, y) ** -3);
  return [big * x + small * (x - 1), (big + small) * y];
}

/** Where the slope along the line through both bodies is nothing, between two places with one such point. */
function balance(mu: number, from: number, to: number): number {
  let [low, high] = [from, to];
  const sign = Math.sign(slopeAt(mu, low, 0)[0]);
  for (let i = 0; i < 80; i++) {
    const middle = (low + high) / 2;
    if (Math.sign(slopeAt(mu, middle, 0)[0]) === sign) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/** The five places that turn with both bodies. */
export function lagrangePoints(mu: number): Record<PointId, Flat> {
  const near = 1e-3 * hillRadius(mu);
  return {
    L1: [balance(mu, 0.2, 1 - near), 0],
    L2: [balance(mu, 1 + near, 2), 0],
    L3: [balance(mu, -2, -0.2), 0],
    L4: [0.5, Math.sqrt(3) / 2],
    L5: [0.5, -Math.sqrt(3) / 2],
  };
}

/** Lines of equal height on the map of the forces, as pairs of ends. */
export interface GravityMap {
  /** x and y of both ends of each piece. */
  readonly ends: Float32Array<ArrayBuffer>;
  /** For each piece, how far up it is: 1 at the hilltops, 0 at the lowest line. */
  readonly heights: Float32Array<ArrayBuffer>;
  /** For each piece, how far it is to the next line. */
  readonly gaps: Float32Array<ArrayBuffer>;
}

const LINES = 26;
/** Size of the grid that the lines are looked for on. */
const AROUND = 720;
const ACROSS = 220;
const LOCAL = 260;
/** The map ends here. */
const REACH = { inner: 0.32, outer: 1.75 };
/** Around the lighter body the map has a finer grid of its own, this many Hill radii each way. */
const CLOSE = 5;
const MOST_CLOSE = 0.35;

/** The heights of the lines, at equal steps on a logarithmic scale, with those of L1 to L3 among them. */
export function mapLevels(mu: number): number[] {
  const points = lagrangePoints(mu);
  const [l1, l2, l3] = [points.L1, points.L2, points.L3].map(([x, y]) => depthAt(mu, x, y));
  const levels = [l1, l2, l3];
  const lowest = 0.12 * l3;
  for (let i = 0; i < LINES; i++) {
    const level = lowest * (0.7 / lowest) ** (i / (LINES - 1));
    // Two lines right next to each other would read as a mistake.
    if (levels.every((other) => Math.abs(Math.log(other / level)) > 0.12)) levels.push(level);
  }
  return levels.sort((a, b) => a - b);
}

/** Draws the map, and pauses after every line. */
export function* drawGravityMap(mu: number): Generator<void, GravityMap, void> {
  const levels = mapLevels(mu);
  const close = Math.min(MOST_CLOSE, CLOSE * hillRadius(mu));
  const gap = Math.atan(close);
  // The map changes fastest across the orbit of the lighter body, so the grid is finest there.
  const fine = 1.2 * Math.sqrt(mu);
  const bend = (from: number) => Math.asinh((from - 1) / fine);
  const [inside, outside] = [bend(REACH.inner), bend(REACH.outer)];
  const ring = (u: number, v: number): Flat => {
    const r = 1 + fine * Math.sinh(inside + (outside - inside) * v);
    const angle = gap + (TAU - 2 * gap) * u;
    return [r * Math.cos(angle), r * Math.sin(angle)];
  };
  const wedge = Math.tan(gap);
  const box = (u: number, v: number): Flat => [
    1 + close * (2 * u - 1),
    wedge * (1 + close) * (2 * v - 1),
  ];
  const grids = [
    { at: ring, columns: AROUND, rows: ACROSS, holds: () => true },
    // Next to the finer grid, the wedge towards the lighter body still belongs to it.
    {
      ...{ at: box, columns: LOCAL, rows: LOCAL },
      holds: ([x, y]: Flat) => Math.abs(y) <= wedge * x,
    },
    ...[1, -1].map((side) => ({
      at: (u: number, v: number): Flat => {
        const [from, to] = side > 0 ? [1 + close, REACH.outer] : [REACH.inner, 1 - close];
        const x = from + (to - from) * u;
        return [x, wedge * x * (2 * v - 1)];
      },
      ...{ columns: 90, rows: 60, holds: () => true },
    })),
  ];
  const ends: number[] = [];
  const heights: number[] = [];
  const gaps: number[] = [];
  const between = Math.log(levels[levels.length - 1] / levels[0]) / (levels.length - 1);
  for (const { at, columns, rows, holds } of grids) {
    const wide = columns + 1;
    const places: Flat[] = [];
    const depths = new Float64Array(wide * (rows + 1));
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < wide; i++) {
        const place = at(i / columns, j / rows);
        depths[places.length] = depthAt(mu, ...place);
        places.push(place);
      }
      if (j % 60 === 0) yield;
    }
    for (const [index, level] of levels.entries()) {
      const height = 1 - index / (levels.length - 1);
      const crossing = (a: number, b: number): Flat => {
        const share = (level - depths[a]) / (depths[b] - depths[a]);
        let x = places[a][0] + (places[b][0] - places[a][0]) * share;
        let y = places[a][1] + (places[b][1] - places[a][1]) * share;
        // One step straight up or down the slope puts it on the line, so that the grids fit together.
        const [sx, sy] = slopeAt(mu, x, y);
        const move = (level - depthAt(mu, x, y)) / Math.max(1e-30, sx * sx + sy * sy);
        const most = Math.hypot(places[b][0] - places[a][0], places[b][1] - places[a][1]);
        if (Math.hypot(sx, sy) * Math.abs(move) < most) {
          x += sx * move;
          y += sy * move;
        }
        return [x, y];
      };
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const first = j * wide + i;
          const corners = [first, first + 1, first + 1 + wide, first + wide];
          const found: Flat[] = [];
          for (let side = 0; side < 4; side++) {
            const [a, b] = [corners[side], corners[(side + 1) % 4]];
            if (depths[a] < level !== depths[b] < level) found.push(crossing(a, b));
          }
          for (let k = 0; k + 1 < found.length; k += 2) {
            if (!holds(found[k]) || !holds(found[k + 1])) continue;
            ends.push(...found[k], ...found[k + 1]);
            heights.push(height);
            gaps.push((level * between) / Math.max(1e-30, Math.hypot(...slopeAt(mu, ...found[k]))));
          }
        }
      }
      yield;
    }
  }
  return {
    ends: new Float32Array(ends),
    heights: new Float32Array(heights),
    gaps: new Float32Array(gaps),
  };
}

/** Position and speed. Time is such that the two bodies take a time of 2 pi for a lap. */
export type Motion = [x: number, y: number, z: number, vx: number, vy: number, vz: number];

function pullOn(mu: number, [x, y, z, vx, vy, vz]: Readonly<Motion>, out: Motion): Motion {
  const big = (1 - mu) / Math.hypot(x, y, z) ** 3;
  const small = mu / Math.hypot(x - 1, y, z) ** 3;
  out[0] = vx;
  out[1] = vy;
  out[2] = vz;
  // The middle of the turn is the centre of mass, which is `mu` away from the heavier body.
  out[3] = 2 * vy + x - mu - big * x - small * (x - 1);
  out[4] = -2 * vx + y - (big + small) * y;
  out[5] = -(big + small) * z;
  return out;
}

const slopes: Motion[] = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0, 0]);
const trial: Motion = [0, 0, 0, 0, 0, 0];

/** One Runge-Kutta step of something light that is let go near two bodies on circular orbits. */
export function coastStep(mu: number, motion: Motion, step: number): void {
  const [k1, k2, k3, k4] = slopes;
  const shifted = (slope: Motion, by: number): Motion => {
    for (let i = 0; i < 6; i++) trial[i] = motion[i] + slope[i] * by;
    return trial;
  };
  pullOn(mu, motion, k1);
  pullOn(mu, shifted(k1, step / 2), k2);
  pullOn(mu, shifted(k2, step / 2), k3);
  pullOn(mu, shifted(k3, step), k4);
  for (let i = 0; i < 6; i++) motion[i] += (step / 6) * (k1[i] + 2 * (k2[i] + k3[i]) + k4[i]);
}

/** The constant of Jacobi, which stays the same on every way: a check of the steps. */
export function jacobiConstant(mu: number, [x, y, z, vx, vy, vz]: Readonly<Motion>): number {
  const [r1, r2] = [Math.hypot(x, y, z), Math.hypot(x - 1, y, z)];
  const pull = (1 - mu) / r1 + mu / r2 + ((x - mu) ** 2 + y * y) / 2;
  return 2 * pull - vx * vx - vy * vy - vz * vz;
}

/**
 * The way of something light, at equal steps of time: x, y and z in turn.
 * @param span time from the first point to the last, 2 pi being one lap of the two bodies
 */
export function coast(mu: number, start: Readonly<Motion>, span: number, points: number) {
  const motion: Motion = [...start];
  const way = new Float32Array(points * 3);
  for (let i = 0; i < points; i++) {
    way.set(motion.slice(0, 3), i * 3);
    let left = span / (points - 1);
    while (Math.abs(left) > 1e-12) {
      // Shorter steps close to either body.
      const near = Math.min(
        Math.hypot(motion[0], motion[1], motion[2]) ** 1.5 / Math.sqrt(1 - mu),
        Math.hypot(motion[0] - 1, motion[1], motion[2]) ** 1.5 / Math.sqrt(mu),
      );
      const step = Math.sign(left) * Math.min(Math.abs(left), Math.max(2e-5, 0.04 * near), 0.05);
      coastStep(mu, motion, step);
      left -= step;
    }
  }
  return way;
}

/** How long it takes until something next to L1 or L2 is 2.72 times as far off, in laps over 2 pi. */
export function driftTime(mu: number, id: 'L1' | 'L2' | 'L3'): number {
  const [x] = lagrangePoints(mu)[id];
  // Murray & Dermott, section 3.7: the roots of the equation for small steps away from the point.
  const pull = (1 - mu) / Math.abs(x) ** 3 + mu / Math.abs(x - 1) ** 3;
  return 1 / Math.sqrt((pull - 2 + Math.sqrt(9 * pull * pull - 8 * pull)) / 2);
}
