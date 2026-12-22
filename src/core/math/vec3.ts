/**
 * Minimal double-precision 3-vector helpers.
 *
 * The simulation works in kilometres across the whole solar system, so all
 * physics stays in JavaScript doubles. Only camera-relative values are handed
 * to the GPU, which is limited to 32-bit floats.
 */
export type Vec3 = [number, number, number];

export const vec3 = (x = 0, y = 0, z = 0): Vec3 => [x, y, z];

export function set(out: Vec3, x: number, y: number, z: number): Vec3 {
  out[0] = x;
  out[1] = y;
  out[2] = z;
  return out;
}

export function copy(out: Vec3, a: Readonly<Vec3>): Vec3 {
  return set(out, a[0], a[1], a[2]);
}

export function add(out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return set(out, a[0] + b[0], a[1] + b[1], a[2] + b[2]);
}

export function sub(out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return set(out, a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function scale(out: Vec3, a: Readonly<Vec3>, s: number): Vec3 {
  return set(out, a[0] * s, a[1] * s, a[2] * s);
}

/** out = a + b * s */
export function addScaled(out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>, s: number): Vec3 {
  return set(out, a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s);
}

export function dot(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 {
  return set(out, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
}

export function length(a: Readonly<Vec3>): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function distance(a: Readonly<Vec3>, b: Readonly<Vec3>): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function normalize(out: Vec3, a: Readonly<Vec3>): Vec3 {
  const l = length(a);
  return l > 0 ? scale(out, a, 1 / l) : set(out, 0, 0, 0);
}

export function lerp(out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>, t: number): Vec3 {
  return set(out, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
