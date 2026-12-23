import { TAU } from '@/core/constants.ts';
import { addScaled, cross, dot, length, scale, type Vec3 } from '@/core/math/vec3.ts';

/**
 * The way of a piece of gas around a black hole that does not spin, once nothing else pulls it.
 *
 * The pull is Newton's plus a term that turns the ellipse by as much per lap as Einstein's theory says,
 * to first order (Nelson & Papaloizou 2000, MNRAS 315, 570): the potential is -G M / r (1 + 3 r_g / r).
 * For it the way can be written down: the distance follows Kepler's laws for a smaller swing, and
 * the angle is that of Kepler times a constant.
 */
export interface Fall {
  /** Closest distance to the hole. */
  closest: number;
  /** One over the half axis; below 0 for what never comes back. */
  bound: number;
  /** When it is closest. */
  at: number;
  /** Angle around the hole for each radian of Kepler's ellipse. */
  turn: number;
  /** Towards the closest point, and the way it moves there. */
  axis: Vec3;
  side: Vec3;
}

/** The hole that pulls. Lengths, times and G M in any units that fit together. */
export interface Hole {
  gm: number;
  /** G M / c^2 */
  gravitational: number;
}

/** (1 - cos z) / z² and (z - sin z) / z³ for z² = `square`, also below 0: Stumpff's functions. */
function stumpff(square: number): [c: number, s: number] {
  if (Math.abs(square) < 0.02) {
    return [
      1 / 2 - square / 24 + square ** 2 / 720 - square ** 3 / 40_320,
      1 / 6 - square / 120 + square ** 2 / 5040 - square ** 3 / 362_880,
    ];
  }
  const z = Math.sqrt(Math.abs(square));
  return square > 0
    ? [(1 - Math.cos(z)) / square, (z - Math.sin(z)) / z ** 3]
    : [(1 - Math.cosh(z)) / square, (Math.sinh(z) - z) / z ** 3];
}

const ovalness = ({ closest, bound }: Fall): number => 1 - closest * bound;

/** The way of something that is at a place with a speed at a moment. */
export function fallOf(
  place: Readonly<Vec3>,
  speed: Readonly<Vec3>,
  time: number,
  hole: Hole,
): Fall {
  const { gm, gravitational } = hole;
  const r = length(place);
  const swing = cross([0, 0, 0], place, speed);
  const h2 = dot(swing, swing);
  const kepler2 = h2 - 6 * gm * gravitational;
  const energy = dot(speed, speed) / 2 - (gm / r) * (1 + (3 * gravitational) / r);
  const bound = (-2 * energy) / gm;
  const p = kepler2 / gm;
  const e = Math.sqrt(Math.max(0, 1 - p * bound));
  const closest = p / (1 + e);
  // Universal variable: how far along the way it is from the closest point.
  const outward = dot(place, speed) / Math.sqrt(gm);
  const root = Math.sqrt(Math.abs(bound));
  const along =
    Math.abs(bound) * r < 1e-9
      ? outward / e
      : bound > 0
        ? Math.atan2(outward * root, 1 - r * bound) / root
        : Math.asinh((outward * root) / e) / root;
  const fall: Fall = {
    closest,
    bound,
    at: 0,
    turn: Math.sqrt(h2 / kepler2),
    axis: [0, 0, 0],
    side: [0, 0, 0],
  };
  const [c, s] = stumpff(bound * along * along);
  fall.at = time - (closest * along + e * along ** 3 * s) / Math.sqrt(gm);
  const angle = fall.turn * angleAt(fall, along, c, s);
  const out = scale([0, 0, 0], place, 1 / r);
  const ahead = cross([0, 0, 0], swing, out);
  scale(ahead, ahead, 1 / Math.sqrt(h2));
  addScaled(fall.axis, scale([0, 0, 0], out, Math.cos(angle)), ahead, -Math.sin(angle));
  addScaled(fall.side, scale([0, 0, 0], ahead, Math.cos(angle)), out, Math.sin(angle));
  return fall;
}

/** Kepler's angle from the closest point. */
function angleAt(fall: Fall, along: number, c: number, s: number): number {
  const square = along * along;
  const x = fall.closest - square * c;
  const y = Math.sqrt(fall.closest * (1 + ovalness(fall))) * along * (1 - fall.bound * square * s);
  return Math.atan2(y, x);
}

/** Time for one lap; endless for what never comes back. */
export const lapTime = ({ bound }: Fall, { gm }: Hole): number =>
  bound > 0 ? TAU / Math.sqrt(gm * bound ** 3) : Infinity;

/**
 * Where it is at another time, and which lap it is on: 0 for the one in which it is closest at `at`.
 * The shader in render/shaders/tides.ts does the same.
 */
export function followFall(fall: Fall, time: number, hole: Hole): { place: Vec3; lap: number } {
  const { closest, bound, axis, side, turn } = fall;
  const lapse = lapTime(fall, hole);
  const lap = Number.isFinite(lapse) ? Math.round((time - fall.at) / lapse) : 0;
  const since = time - fall.at - (lap ? lap * lapse : 0);
  const e = ovalness(fall);
  const wanted = Math.sqrt(hole.gm) * Math.abs(since);
  // The way of something that only just never comes back is a good first guess: Barker's equation.
  const half = (1.5 * wanted) / e;
  const third = (2 * closest) / e;
  const cube = Math.cbrt(half * 2 + Math.sqrt(4 * half * half + third ** 3));
  let along = cube > 0 ? cube - third / cube : 0;
  if (bound > 0) along = Math.min(along, Math.PI / Math.sqrt(bound));
  let [c, s] = stumpff(bound * along * along);
  for (let i = 0; i < 7; i++) {
    const square = along * along;
    const reached = closest * along + e * square * along * s;
    along -= (reached - wanted) / (closest + e * square * c);
    [c, s] = stumpff(bound * along * along);
  }
  const r = closest + e * along * along * c;
  const angle = Math.sign(since || 1) * angleAt(fall, along, c, s) + lap * TAU;
  const place = scale([0, 0, 0], axis, r * Math.cos(angle * turn));
  return { place: addScaled(place, place, side, r * Math.sin(angle * turn)), lap };
}
