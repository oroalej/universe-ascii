import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Magnetic fields as the sum of simple patterns ("spherical harmonics"), the form in which they are
 * published. Lengths are in radii of the body, on axes that turn with it: x through the prime
 * meridian, z along the axis that it spins around.
 */
export interface Harmonics {
  readonly degree: number;
  /**
   * Schmidt semi-normalised coefficients: g and h in turn, for every order m from 0 to n of every
   * degree n. The unit sets the unit of the field.
   */
  readonly coefficients: ArrayLike<number>;
}

/** Writes the field at a place to `out`. */
export type FieldFunction = (x: number, y: number, z: number, out: Vec3) => void;

/** Place of g(n, m) in the list; h(n, m) comes right after it. */
export const slot = (n: number, m: number): number => n * (n + 1) + 2 * m - 2;

/** Shares of degree n in the radial and the sideways field, at a distance. */
type RadialPart = (n: number, r: number) => readonly [radial: number, sideways: number];

/** The field of currents inside the body, which goes on for ever. */
const fromInside: RadialPart = (n, r) => {
  const fall = r ** -(n + 2);
  return [(n + 1) * fall, fall];
};

/**
 * A field that the wind pulls straight outwards from the distance `source` on, with coefficients for
 * the radial field on the surface: Wang & Sheeley 1992, ApJ 392, 310.
 */
const pulledOut =
  (source: number): RadialPart =>
  (n, r) => {
    const fall = r ** -(n + 2);
    const whole = n + 1 + n * source ** -(2 * n + 1);
    const back = (r / source) ** (2 * n + 1);
    return [(fall * (n + 1 + n * back)) / whole, (fall * (1 - back)) / whole];
  };

function evaluate({ degree, coefficients }: Harmonics, part: RadialPart): FieldFunction {
  const size = degree + 1;
  const p = new Float64Array(size * size);
  const slope = new Float64Array(size * size);
  return (x, y, z, out) => {
    const r = Math.hypot(x, y, z);
    const cos = z / r;
    // On the axis itself east and west mean nothing.
    const sin = Math.max(1e-9, Math.hypot(x, y) / r);
    const [cosLon, sinLon] = sin > 1e-9 ? [x / (r * sin), y / (r * sin)] : [1, 0];
    let [up, south, east] = [0, 0, 0];
    p[0] = 1;
    slope[0] = 0;
    for (let n = 1; n <= degree; n++) {
      const [radial, sideways] = part(n, r);
      let [cosM, sinM] = [1, 0];
      for (let m = 0; m <= n; m++) {
        const at = n * size + m;
        if (m === n) {
          const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
          const before = at - size - 1;
          p[at] = k * sin * p[before];
          slope[at] = k * (cos * p[before] + sin * slope[before]);
        } else {
          const root = Math.sqrt(n * n - m * m);
          const a = (2 * n - 1) / root;
          const b = n - 1 > m ? Math.sqrt((n - 1) ** 2 - m * m) / root : 0;
          p[at] = a * cos * p[at - size];
          slope[at] = a * (cos * slope[at - size] - sin * p[at - size]);
          if (b > 0) {
            p[at] -= b * p[at - 2 * size];
            slope[at] -= b * slope[at - 2 * size];
          }
        }
        const g = coefficients[slot(n, m)];
        const h = coefficients[slot(n, m) + 1];
        const along = g * cosM + h * sinM;
        up += radial * along * p[at];
        south -= sideways * along * slope[at];
        east += (sideways * m * (g * sinM - h * cosM) * p[at]) / sin;
        [cosM, sinM] = [cosM * cosLon - sinM * sinLon, sinM * cosLon + cosM * sinLon];
      }
    }
    const outward = up * sin + south * cos;
    out[0] = outward * cosLon - east * sinLon;
    out[1] = outward * sinLon + east * cosLon;
    out[2] = up * cos - south * sin;
  };
}

/** The field outside a planet, from the currents inside it. */
export const planetField = (harmonics: Harmonics): FieldFunction => evaluate(harmonics, fromInside);

/** The field of a star whose wind pulls it straight from the distance `source` on. */
export function windField(harmonics: Harmonics, source: number): FieldFunction {
  const inside = evaluate(harmonics, pulledOut(source));
  return (x, y, z, out) => {
    const r = Math.hypot(x, y, z);
    if (r < source) {
      inside(x, y, z, out);
      return;
    }
    const share = source / r;
    inside(x * share, y * share, z * share, out);
    for (let axis = 0; axis < 3; axis++) out[axis] *= share * share;
  };
}

/** The part of a field that a bar magnet in the centre would make. */
export interface Dipole {
  /** Field on its equator, at the surface. */
  strength: number;
  /** Direction of the north magnetic pole in the sense of a compass: field lines come in there. */
  pole: Vec3;
}

export function dipoleOf({ coefficients }: Harmonics): Dipole {
  const [g10, g11, h11] = [coefficients[0], coefficients[2], coefficients[3]];
  const strength = Math.hypot(g10, g11, h11);
  return { strength, pole: [-g11 / strength, -h11 / strength, -g10 / strength] };
}

export interface FieldLine {
  /** Radii of the body: x, y and z in turn, in the direction that a compass needle points. */
  readonly points: Float32Array;
  readonly length: number;
}

export interface TraceLimits {
  /** Lines end here, radii from the centre. */
  reach: number;
  /** Longest step, as a share of the distance from the centre. */
  step?: number;
  /** Radius at the poles, for bodies that are flattened. */
  polar?: number;
  maxPoints?: number;
}

/** Follows the field from a place, with it (1) or against it (-1), down to the surface. */
export function follow(
  field: FieldFunction,
  start: Readonly<Vec3>,
  sense: 1 | -1,
  { reach, step = 0.05, polar = 1, maxPoints = 400 }: TraceLimits,
): number[] {
  const b: Vec3 = [0, 0, 0];
  const values: number[] = [...start];
  let [x, y, z] = start;
  const direction = (px: number, py: number, pz: number): Vec3 => {
    field(px, py, pz, b);
    const size = sense / (Math.hypot(b[0], b[1], b[2]) || 1);
    return [b[0] * size, b[1] * size, b[2] * size];
  };
  let r = Math.hypot(x, y, z / polar);
  while (values.length < maxPoints * 3) {
    // Low lines are the crooked ones.
    const s = step * Math.min(r, 0.25 + 2 * Math.max(0, r - 1));
    const [ax, ay, az] = direction(x, y, z);
    const [mx, my, mz] = direction(x + (ax * s) / 2, y + (ay * s) / 2, z + (az * s) / 2);
    const next = [x + mx * s, y + my * s, z + mz * s];
    const height = Math.hypot(next[0], next[1], next[2] / polar);
    if (height < 1) {
      const share = (r - 1) / (r - height);
      values.push(x + mx * s * share, y + my * s * share, z + mz * s * share);
      break;
    }
    [x, y, z] = next;
    r = height;
    values.push(x, y, z);
    if (height > reach) break;
  }
  return values;
}

/** The whole line through a place, in the direction of the field. */
export function fieldLine(
  field: FieldFunction,
  through: Readonly<Vec3>,
  limits: TraceLimits,
): FieldLine {
  const back = follow(field, through, -1, limits);
  const forward = follow(field, through, 1, limits);
  const length = (back.length + forward.length) / 3 - 1;
  const points = new Float32Array(length * 3);
  const before = back.length / 3;
  for (let i = 0; i < before; i++) {
    for (let axis = 0; axis < 3; axis++) points[(before - 1 - i) * 3 + axis] = back[i * 3 + axis];
  }
  points.set(forward, (before - 1) * 3);
  return { points, length };
}
