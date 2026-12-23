/**
 * How light runs around a black hole that does not spin, and what somebody next to it sees.
 *
 * Lengths are in G M / c^2: the horizon is at 2, and light can circle at 3. Directions are given by their angle from
 * straight up, away from the hole. Light is followed backwards, from the eye to where it comes from.
 */

/** Light that would pass closer than this, if it ran straight, ends in the hole: sqrt(27), Hilbert 1917. */
export const CRITICAL_MISS = Math.sqrt(27);
export const HORIZON = 2;
export const LIGHT_CIRCLE = 3;
/** The closest circle on which anything can stay. */
export const LAST_ORBIT = 6;

/** Somebody at a distance `r` from the middle. */
export interface Watcher {
  r: number;
  /** Speed towards the hole, compared with somebody who hovers there, in units of that of light. */
  speed: number;
  /** What light from far away has gained, before the speed changes it further: its energy is this times 1 + speed cos. */
  scale: number;
}

/** Speed of something that fell from far away, where it was at rest: 1 at the horizon, and still defined inside. */
export const fallSpeed = (r: number): number => Math.sqrt(2 / r);

/**
 * Falls straight in from far away. With a `share` below 1 it is that much slower, as if it had just been let go, which
 * only works outside of the horizon.
 */
export function falling(r: number, share = 1): Watcher {
  const speed = share * fallSpeed(r);
  if (share === 1) return { r, speed, scale: 1 };
  return { r, speed, scale: Math.sqrt((1 - 2 / r) / (1 - speed * speed)) };
}
/** Stays where it is, which takes a rocket. */
export const hovering = (r: number): Watcher => falling(r, 0);

/** Energy that the light had far away, for energy 1 at the eye. Not above 0: it never came from outside. */
export const energyAt = ({ speed, scale }: Watcher, cos: number): number =>
  scale * (1 + speed * cos);
/** Bluer than 1, redder below: energy at the eye over that far away. */
export const shiftAt = (watcher: Watcher, cos: number): number => 1 / energyAt(watcher, cos);

/** The angle from straight up beyond which it is dark. The dark disc is around straight down. */
export function edgeOfDark({ r, speed, scale }: Watcher): number {
  // Light arrives at `angle` from a miss of r sin / (scale (1 + speed cos)). Solve that for the critical miss.
  const reach = CRITICAL_MISS * scale;
  const lean = Math.atan2(reach * speed, r);
  const rest = Math.asin(Math.min(1, reach / Math.hypot(r, reach * speed)));
  return r > LIGHT_CIRCLE ? lean + Math.PI - rest : lean + rest;
}
/** Angle from the middle of the dark disc to its edge. */
export const darkRadius = (watcher: Watcher): number => Math.PI - edgeOfDark(watcher);

const GAUSS: readonly (readonly [at: number, weight: number])[] = [
  [0.0950125098376374, 0.1894506104550685],
  [0.2816035507792589, 0.1826034150449236],
  [0.4580167776572274, 0.1691565193950025],
  [0.6178762444026438, 0.1495959888165767],
  [0.755404408355003, 0.1246289712555339],
  [0.8656312023878318, 0.0951585116824928],
  [0.9445750230732326, 0.0622535239386479],
  [0.9894009349916499, 0.0271524594117541],
];
function integrate(f: (t: number) => number, from: number, to: number): number {
  const middle = (from + to) / 2;
  const half = (to - from) / 2;
  return (
    half * GAUSS.reduce((sum, [x, w]) => sum + w * (f(middle - half * x) + f(middle + half * x)), 0)
  );
}

/**
 * The path of light with a given miss: (du/dphi)^2 = 1 / miss^2 - u^2 + 2 u^3 with u = 1 / r, as in Chandrasekhar 1983,
 * The Mathematical Theory of Black Holes, section 20. The substitutions take away the peaks at its closest point and at
 * the circle of light, so that few points are enough.
 */
function pathOf(miss: number) {
  const c = 1 / (miss * miss);
  if (miss > CRITICAL_MISS) {
    const third = Math.acos(1 - 54 * c) / 3;
    const root = (k: number) => 1 / 6 + Math.cos(third - (2 * Math.PI * k) / 3) / 3;
    const [inner, closest, low] = [root(0), root(1), root(2)];
    const middle = (inner + closest) / 2;
    const half = (inner - closest) / 2;
    const place = (u: number) => -Math.acosh(Math.max(1, (middle - u) / half));
    const slope = (t: number) => 1 / Math.sqrt(2 * (middle - half * Math.cosh(t) - low));
    return { closest, place, slope };
  }
  const third = Math.acosh(Math.max(1, 54 * c - 1)) / 3;
  const low = 1 / 6 - Math.cosh(third) / 3;
  const middle = 1 / 6 + Math.cosh(third) / 6;
  const width = Math.max(1e-12, (Math.sqrt(3) / 6) * Math.sinh(third));
  const place = (u: number) => Math.asinh((u - middle) / width);
  const slope = (t: number) => 1 / Math.sqrt(2 * (middle + width * Math.sinh(t) - low));
  /** It has no closest point, and goes all the way in. */
  return { closest: Infinity, place, slope };
}

/** Angle around the hole that light covers between two distances, without passing its closest point. */
export function turnBetween(miss: number, near: number, far: number): number {
  if (miss < 1e-9) return 0;
  const { place, slope } = pathOf(miss);
  const [start, middle, end] = [place(1 / far), 0, place(1 / near)];
  if (start < middle && end > middle)
    return integrate(slope, start, middle) + integrate(slope, middle, end);
  const halfway = (start + end) / 2;
  return integrate(slope, start, halfway) + integrate(slope, halfway, end);
}
/** The closest that light with a miss above the critical one comes. */
export const closestPoint = (miss: number): number => 1 / pathOf(miss).closest;

/** How far light bends that passes by from far away to far away, radians. */
export const deflection = (miss: number): number =>
  2 * turnBetween(miss, closestPoint(miss), Infinity) - Math.PI;

/**
 * Where in the sky the light comes from that arrives at some angle, also from straight up. It goes on beyond half a turn
 * for light that ran around the hole. Null in the dark.
 */
export function sourceAngle(watcher: Watcher, angle: number): number | null {
  if (angle >= edgeOfDark(watcher)) return null;
  const { r, speed } = watcher;
  const cos = Math.cos(angle);
  const miss = (r * Math.sin(angle)) / energyAt(watcher, cos);
  if (cos + speed >= 0) return turnBetween(miss, r, Infinity);
  const closest = Math.min(r, closestPoint(miss));
  return 2 * turnBetween(miss, closest, Infinity) - turnBetween(miss, r, Infinity);
}

/** Where a function crosses zero between two places, by the method of Ridders 1979. */
function solve(f: (x: number) => number, from: number, to: number): number {
  let [low, high] = [from, to];
  let [atLow, atHigh] = [f(low), f(high)];
  if (atLow * atHigh > 0) return Math.abs(atLow) < Math.abs(atHigh) ? low : high;
  let best = low;
  for (let i = 0; i < 30; i++) {
    const middle = (low + high) / 2;
    const atMiddle = f(middle);
    const root = Math.sqrt(atMiddle * atMiddle - atLow * atHigh);
    if (root === 0) return middle;
    const next = middle + ((middle - low) * Math.sign(atLow - atHigh) * atMiddle) / root;
    const atNext = f(next);
    if (Math.abs(next - best) < 1e-9 * to) return next;
    best = next;
    if (atMiddle * atNext < 0) {
      [low, high, atLow, atHigh] =
        next > middle ? [middle, next, atMiddle, atNext] : [next, middle, atNext, atMiddle];
    } else if (atLow * atNext < 0) [high, atHigh] = [next, atNext];
    else [low, atLow] = [next, atNext];
  }
  return best;
}

/** The light of something at another place around the hole, as somebody far out sees it. */
export interface Ray {
  /** Angle from straight up at which it arrives. */
  angle: number;
  miss: number;
  /** Whether the light first went inwards when it set out. */
  inwards: boolean;
}

/**
 * The shortest way of light from a place `from` the middle to a watcher further out, an angle `apart` around the hole.
 * The watcher hovers.
 */
export function rayFrom(from: number, apart: number, watcher: Watcher): Ray {
  const { r } = watcher;
  // Up to this miss, light can set out from there at all.
  const widest = from > LIGHT_CIRCLE ? from / Math.sqrt(1 - 2 / from) : CRITICAL_MISS;
  const direct = (miss: number) => turnBetween(miss, from, r);
  const around = (miss: number) => {
    const closest = Math.min(from, closestPoint(miss));
    return direct(miss) + 2 * turnBetween(miss, closest, from);
  };
  const inwards = from > LIGHT_CIRCLE && apart > direct(widest * (1 - 1e-9));
  const miss = inwards
    ? solve((m) => around(m) - apart, CRITICAL_MISS * (1 + 1e-12), widest)
    : solve((m) => direct(m) - apart, 0, widest * (1 - 1e-12));
  const sin = (miss * watcher.scale) / r;
  return { angle: Math.PI - Math.asin(Math.min(1, sin)), miss, inwards };
}

/**
 * Energy at a far watcher over that on board, for light from something that falls straight in from far away: the
 * exact Doppler shift and the pull together.
 */
export function shiftFromFaller(from: number, { miss, inwards }: Ray, watcher: Watcher): number {
  const slow = 1 - 2 / from;
  const outward = Math.sqrt(Math.max(0, 1 - slow * (miss / from) ** 2)) * (inwards ? -1 : 1);
  const onBoard = (1 + fallSpeed(from) * outward) / slow;
  return 1 / (onBoard * watcher.scale);
}

/** Rows of `lightTable`, and how close to the edge of the dark they go: exp(-DEPTH) of the way there. */
export const TABLE = { rows: 256, depth: 11, turns: 4 * Math.PI } as const;

/**
 * The whole sky of a watcher, for shaders. Two lists of numbers:
 * - `sources`: where light comes from, by how close to the edge of the dark it arrives, even in the logarithm.
 * - `images`: the other way round. For angles of a source from 0 to two whole turns, the angle at which it arrives, and
 *   how fast that changes.
 */
export function lightTable(watcher: Watcher) {
  const { rows, depth, turns } = TABLE;
  const edge = edgeOfDark(watcher);
  const sources = new Float32Array(rows);
  const angles = new Float64Array(rows);
  for (let i = 0; i < rows; i++) {
    angles[i] = edge * (1 - Math.exp((-depth * i) / (rows - 1)));
    sources[i] = sourceAngle(watcher, angles[i])!;
  }
  const images = new Float32Array(rows * 2 * 2);
  let row = 0;
  for (let i = 0; i < rows * 2; i++) {
    const source = (turns * i) / (rows * 2 - 1);
    while (row < rows - 2 && sources[row + 1] < source) row++;
    const width = sources[row + 1] - sources[row];
    const share = Math.min(1, (source - sources[row]) / width);
    const place = ((row + share) * depth) / (rows - 1);
    // Between two rows the source moves evenly with the logarithm.
    images[2 * i] = edge * (1 - Math.exp(-place));
    images[2 * i + 1] = (edge * Math.exp(-place) * (depth / (rows - 1))) / width;
  }
  return { edge, sources, images };
}
export type LightTable = ReturnType<typeof lightTable>;

/** At which angle light arrives from a source, from the table: a quick look-up for names on the screen. */
export function arrivalAngle({ images }: LightTable, source: number): number {
  const at = Math.min(images.length / 2 - 1.001, (source / TABLE.turns) * (images.length / 2 - 1));
  const row = Math.floor(at);
  return images[2 * row] + (images[2 * row + 2] - images[2 * row]) * (at - row);
}
