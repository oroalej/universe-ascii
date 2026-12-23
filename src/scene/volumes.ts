import { AdditiveBlending, Matrix4 } from 'three';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** For things that glow and never touch the depth buffer. */
export const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

const matrix = new Matrix4();

/** The matrix that turns, scales and moves an object. The next call writes over it. */
export function toMatrix(axes: Mat3, size: number, place: Readonly<Vec3>): Matrix4 {
  const [a, b, c, d, e, f, g, h, i] = axes.map((value) => value * size);
  const [x, y, z] = place;
  return matrix.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}
