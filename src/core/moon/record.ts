import { indexAt, ramp } from '@/core/stories/stages.ts';
import { smoothWeights } from '@/core/tides/record.ts';

/**
 * Reads the computed collision and what became of its debris, as packed by tools/moon/pack.py.
 *
 * The file starts with the length of a text in JSON, and that text. Then come, one after the other: x, y and z of
 * all grains, their heat, how far apart they are and what they are made of; height and heat of the Earth's
 * surface; which grain each ball was; and the balls. Series over time are kept as changes, grain by grain.
 *
 * Lengths are in units of 1000 km, times in hours since contact, speeds in km/s, on axes around the Earth's middle.
 */
interface Head {
  place: number;
  heat: number;
  height: number;
  speed: number;
  across: number;
  down: number;
  /** When the maps of the Earth are from, and how far it had turned by then, radians. */
  moments: number[];
  turned: number[];
  /** The first of those moments at which grains are known. */
  from: number;
  grains: number;
  balls: number;
  /** When the balls are known, and how many are left then. */
  hours: number[];
  left: number[];
  /** Mass of the Earth then, in Earths. */
  earth: number[];
  /** Mass of a grain, 10^21 kg. */
  each: number;
}

/** 0 the Earth's rock, 1 its iron, 2 and 3 the same of Theia. */
export type Matter = 0 | 1 | 2 | 3;

export interface BirthRecord {
  head: Head;
  /** For each moment, three numbers for each grain, in steps of `head.place`. */
  places: readonly Int16Array[];
  /** For each moment and grain, in steps of `head.heat` kelvin. 0 for a grain inside the Earth. */
  heat: readonly Uint8Array[];
  /** Distance from grain to grain, 16 steps for each factor of 2, and 128 for 1000 km. */
  apart: readonly Uint8Array[];
  matter: Uint8Array;
  /** For each moment, a map from west to east and south to north. */
  heights: readonly Uint16Array[];
  warmth: readonly Uint8Array[];
  /** Which grain a ball was, or 65535. */
  same: Uint16Array;
  /** The balls that are left at each of `head.hours`: x, y and z of all, and mass in grains. */
  balls: readonly { places: Int16Array; speeds: Int16Array; masses: Uint16Array }[];
}

/** Undoes `planes` of pack.py: sixteen bits for each value, from the changes of the changes. */
function unfold(bytes: Uint8Array, at: number, rows: number, moments: number): Int16Array[] {
  const size = rows * moments;
  const out = Array.from({ length: moments }, () => new Int16Array(rows));
  for (let row = 0, k = at; row < rows; row++) {
    let value = 0;
    let step = 0;
    for (let moment = 0; moment < moments; moment++, k++) {
      const folded = bytes[k] | (bytes[k + size] << 8);
      const change = (folded >>> 1) ^ -(folded & 1);
      if (moment === 0) value = change;
      else {
        step = moment === 1 ? change : step + change;
        value += step;
      }
      out[moment][row] = value;
    }
  }
  return out;
}

function unfoldBytes(bytes: Uint8Array, at: number, rows: number, moments: number): Uint8Array[] {
  const out = Array.from({ length: moments }, () => new Uint8Array(rows));
  for (let row = 0, k = at; row < rows; row++) {
    let value = 0;
    for (let moment = 0; moment < moments; moment++, k++) {
      value = (value + bytes[k]) & 255;
      out[moment][row] = value;
    }
  }
  return out;
}

export function parseBirth(data: ArrayBuffer): BirthRecord {
  const bytes = new Uint8Array(data);
  const [length] = new Uint32Array(data, 0, 1);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Head;
  let at = 4 + length;
  const { grains, across, down, moments, from } = head;
  const known = moments.length - from;
  const wide = () => {
    const values = unfold(bytes, at, grains, known);
    at += 2 * grains * known;
    return values;
  };
  const [x, y, z] = [wide(), wide(), wide()];
  const places = x.map((_, k) => {
    const all = new Int16Array(3 * grains);
    for (let i = 0; i < grains; i++) {
      all[3 * i] = x[k][i];
      all[3 * i + 1] = y[k][i];
      all[3 * i + 2] = z[k][i];
    }
    return all;
  });
  const narrow = (rows: number, many: number) => {
    const values = unfoldBytes(bytes, at, rows, many);
    at += rows * many;
    return values;
  };
  const heat = narrow(grains, known);
  const apart = narrow(grains, known);
  const matter = bytes.slice(at, (at += grains));
  const cells = across * down;
  const heights = unfold(bytes, at, cells, moments.length).map(
    (values) => new Uint16Array(values.buffer),
  );
  at += 2 * cells * moments.length;
  const warmth = narrow(cells, moments.length);
  const take = (count: number) => data.slice(at, (at += 2 * count));
  const same = new Uint16Array(take(head.balls));
  const balls = head.left.map((count) => ({
    places: new Int16Array(take(3 * count)),
    speeds: new Int16Array(take(3 * count)),
    masses: new Uint16Array(take(count)),
  }));
  return { head, places, heat, apart, matter, heights, warmth, same, balls };
}

export interface Around {
  four: readonly [number, number, number, number];
  weights: readonly [number, number, number, number];
}

/** The four moments around a time, and how much each of them counts for a smooth way through them. */
export function around(times: readonly number[], time: number): Around {
  const last = times.length - 1;
  const index = Math.min(last - 1, indexAt(times, time));
  const share = ramp(time, times[index], times[index + 1]);
  const four = [index - 1, index, index + 1, index + 2].map((i) =>
    Math.min(last, Math.max(0, i)),
  ) as [number, number, number, number];
  const when = four.map((i) => times[i]) as [number, number, number, number];
  // A moment before the first or after the last one, so that no two are at the same time.
  if (index === 0) when[0] = 2 * when[1] - when[2];
  if (index === last - 1) when[3] = 2 * when[2] - when[1];
  return { four, weights: smoothWeights(when, share) };
}

/**
 * Moments at which the melt gets a new pattern, so that it is drawn out by the streams but never beyond recognition:
 * often at first, more seldom later. Counted from the first moment at which grains are known.
 */
export function freshMoments({ moments, from }: Head): number[] {
  const fresh = [0];
  let next = moments[from];
  for (let i = from + 1; i < moments.length; i++) {
    next = Math.max(next, moments[from + fresh[fresh.length - 1]]);
    const wait = Math.min(0.7, 0.16 + 0.08 * Math.max(0, next));
    if (moments[i] < next + wait) continue;
    fresh.push(i - from);
    next = moments[i];
  }
  return fresh;
}

/** The two patterns that are seen at a time: from which of `fresh` each is, and the share of the second. */
export function patternsAt(
  { moments, from }: Head,
  fresh: readonly number[],
  hours: number,
): { one: number; two: number; share: number } {
  const times = fresh.map((i) => moments[from + i]);
  const last = Math.min(times.length - 2, indexAt(times, hours));
  const share = ramp(hours, times[last], times[last + 1]);
  // The latest one comes while the one before it goes. They take turns in being first.
  const [latest, before] = [fresh[last], fresh[Math.max(0, last - 1)]];
  return last % 2 === 0
    ? { one: latest, two: before, share: 1 - share }
    : { one: before, two: latest, share };
}

/** G in units of 1000 km, hours and 10^21 kg. */
const GRAVITY = 0.066743 * 3.6 ** 2;
const EARTH_MASS = 5972.2;
/** Stumpff's functions, for any kind of orbit. */
function stumpff(square: number): [number, number] {
  if (Math.abs(square) < 1e-3) return [0.5 - square / 24, 1 / 6 - square / 120];
  const z = Math.sqrt(Math.abs(square));
  return square > 0
    ? [(1 - Math.cos(z)) / square, (z - Math.sin(z)) / z ** 3]
    : [(1 - Math.cosh(z)) / square, (Math.sinh(z) - z) / z ** 3];
}

/**
 * Follows a ball around the Earth for some hours: Kepler's problem in universal variables, as in Bate, Mueller &
 * White 1971. Writes the place, 1000 km.
 */
export function followBall(
  [x, y, z, u, v, w]: readonly number[],
  earth: number,
  hours: number,
  out: Float64Array | number[],
): void {
  const gm = GRAVITY * EARTH_MASS * earth;
  const root = Math.sqrt(gm);
  const r0 = Math.hypot(x, y, z);
  const outward = (x * u + y * v + z * w) / root;
  const alpha = 2 / r0 - (u * u + v * v + w * w) / gm;
  let chi = root * Math.abs(alpha) * hours;
  for (let i = 0; i < 12; i++) {
    const square = chi * chi;
    const [c, s] = stumpff(alpha * square);
    const r = square * c + outward * chi * (1 - alpha * square * s) + r0 * (1 - alpha * square * c);
    const off =
      root * hours -
      (square * chi * s + outward * square * c + r0 * chi * (1 - alpha * square * s));
    chi += off / r;
    if (Math.abs(off) < 1e-6 * root) break;
  }
  const square = chi * chi;
  const [c, s] = stumpff(alpha * square);
  const f = 1 - (square / r0) * c;
  const g = hours - (square * chi * s) / root;
  out[0] = f * x + g * u;
  out[1] = f * y + g * v;
  out[2] = f * z + g * w;
}

/** Radius of a ball of moon rock, 1000 km. */
export const ballRadius = (grains: number, each: number): number =>
  Math.cbrt((3 * grains * each) / (4 * Math.PI * 3.34));

/**
 * Where the balls are at a time: each follows its orbit from the moment before, and from the one after backwards,
 * and gives way from the one to the other. Fills four numbers for each: its place and its radius, 1000 km.
 * @returns how many there are. Number 0 is the one that becomes the Moon.
 */
export function ballsAt({ head, balls }: BirthRecord, hours: number, out: Float32Array): number {
  const { hours: times, left, place, speed, earth, each } = head;
  const index = Math.min(times.length - 2, indexAt(times, hours));
  const share = ramp(hours, times[index], times[index + 1]);
  const blend = share * share * (3 - 2 * share);
  const [from, to] = [balls[index], balls[index + 1]];
  const [many, later] = [left[index], left[index + 1]];
  const one = new Float64Array(3);
  const two = new Float64Array(3);
  const state = (of: typeof from, count: number, i: number) => [
    of.places[i] * place,
    of.places[count + i] * place,
    of.places[2 * count + i] * place,
    // From km/s to 1000 km an hour.
    of.speeds[i] * speed * 3.6,
    of.speeds[count + i] * speed * 3.6,
    of.speeds[2 * count + i] * speed * 3.6,
  ];
  for (let i = 0; i < many; i++) {
    followBall(state(from, many, i), earth[index], hours - times[index], one);
    let size = ballRadius(from.masses[i], each);
    if (i < later) {
      followBall(state(to, later, i), earth[index + 1], hours - times[index + 1], two);
      for (let k = 0; k < 3; k++) one[k] += (two[k] - one[k]) * blend;
      size += (ballRadius(to.masses[i], each) - size) * blend;
    }
    out.set(one, 4 * i);
    out[4 * i + 3] = size;
  }
  return many;
}
