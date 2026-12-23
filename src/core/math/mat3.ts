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

/** Turns one set of axes into another by a share of the way, the short way round. Both must be rotations. */
export function turnBetween(from: Readonly<Mat3>, to: Readonly<Mat3>, share: number): Mat3 {
  if (share <= 0) return [...from];
  if (share >= 1) return [...to];
  const turn = multiply(to, transpose(from));
  const [x, y, z] = [turn[7] - turn[5], turn[2] - turn[6], turn[3] - turn[1]];
  const sine = Math.hypot(x, y, z);
  const angle = Math.atan2(sine, turn[0] + turn[4] + turn[8] - 1);
  // Too small to turn, or exactly half a turn, which has no short way.
  if (sine < 1e-12) return [...(share < 0.5 ? from : to)];
  return multiply(rotationAbout([x / sine, y / sine, z / sine], angle * share), from);
}

/** Active rotation of a vector about an axis of length 1 by `a` radians: Rodrigues' formula. */
export function rotationAbout([x, y, z]: Readonly<Vec3>, a: number): Mat3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  return [
    ...[c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    ...[y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    ...[z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ] as Mat3;
}
