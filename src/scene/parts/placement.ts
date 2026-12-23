import { Matrix4, type Object3D } from 'three';
import type { Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * For things that shaders move or that are larger than three.js knows. `order` is that of drawing:
 * the lowest first.
 */
export function alwaysDrawn<T extends Object3D>(object: T, order = 0): T {
  object.frustumCulled = false;
  object.renderOrder = order;
  return object;
}

/** The same for things that `place` moves. */
export function handPlaced<T extends Object3D>(object: T, order = 0): T {
  object.matrixAutoUpdate = false;
  return alwaysDrawn(object, order);
}

/**
 * Turns, scales and moves an object at once.
 * @param axes its own axes as columns, on ecliptic axes
 * @param size km per unit, for all axes or for each of its own
 * @param at relative to the camera, km
 */
export function place(
  object: Object3D,
  axes: Readonly<Mat3>,
  size: number | Readonly<Vec3>,
  at: Readonly<Vec3>,
): void {
  const [a, b, c] = typeof size === 'number' ? [size, size, size] : size;
  object.matrix.set(
    ...[axes[0] * a, axes[1] * b, axes[2] * c, at[0]],
    ...[axes[3] * a, axes[4] * b, axes[5] * c, at[1]],
    ...[axes[6] * a, axes[7] * b, axes[8] * c, at[2]],
    ...[0, 0, 0, 1],
  );
  object.matrixWorldNeedsUpdate = true;
}

const turn = new Matrix4();

/** Turns an object that keeps a position and a scale of its own. */
export function turnTo(object: Object3D, axes: Readonly<Mat3>): void {
  const [a, b, c, d, e, f, g, h, i] = axes;
  object.quaternion.setFromRotationMatrix(turn.set(a, b, c, 0, d, e, f, 0, g, h, i, 0, 0, 0, 0, 1));
}
