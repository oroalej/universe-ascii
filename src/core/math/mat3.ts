import { set, type Vec3 } from './vec3.ts';

/** Row-major 3x3 matrix. `apply(out, m, v)` computes m * v. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const identity = (): Mat3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function apply(out: Vec3, m: Readonly<Mat3>, v: Readonly<Vec3>): Vec3 {
  return set(
    out,
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  );
}

/** Applies the transpose, which is the inverse for a rotation. */
export function applyTranspose(out: Vec3, m: Readonly<Mat3>, v: Readonly<Vec3>): Vec3 {
  return set(
    out,
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  );
}

export function multiply(a: Readonly<Mat3>, b: Readonly<Mat3>): Mat3 {
  const out = identity();
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6];
    }
  }
  return out;
}

export function transpose(m: Readonly<Mat3>): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

/** Active rotation of a vector about +X by `a` radians. */
export function rotationX(a: number): Mat3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

/** Active rotation of a vector about +Y by `a` radians. */
export function rotationY(a: number): Mat3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

/** Active rotation of a vector about +Z by `a` radians. */
export function rotationZ(a: number): Mat3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}
