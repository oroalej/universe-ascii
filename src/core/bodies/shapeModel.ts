import { cross, dot, sub, type Vec3 } from '@/core/math/vec3.ts';

/** Directions in which the height of the horizon is known, from the east by way of the north. */
export const HORIZON_DIRECTIONS = 16;

/** The measured ground of a body that is too lumpy for three axes, on body-fixed axes. */
export interface ShapeModel {
  /** x, y and z of every point, km. */
  positions: Float32Array;
  /** Three points for every plate, counterclockwise as seen from outside. */
  corners: Uint16Array;
  /** For every point the sine of the height of its horizon in each direction, times 255. */
  horizons: Uint8Array;
}

/**
 * Reads a file made by tools/assets/build_shapes.py or build_apophis.py.
 * @param step km from one whole number in it to the next
 */
export function parseShape(data: ArrayBuffer, step: number): ShapeModel {
  const [points, plates] = new Uint16Array(data, 0, 2);
  const cornersAt = 4 + points * 6;
  const horizonsAt = cornersAt + plates * 6;
  const places = new Int16Array(data, 4, points * 3);
  return {
    positions: Float32Array.from(places, (value) => value * step),
    corners: new Uint16Array(data, cornersAt, plates * 3),
    horizons: new Uint8Array(data, horizonsAt, points * HORIZON_DIRECTIONS),
  };
}

/**
 * How far below the ground a place is, looking in a direction: the way to the first plate above it, km. 0 for a place
 * outside, from where such a line goes through the body an even number of times.
 */
export function depthBelow(
  { positions, corners }: ShapeModel,
  place: Readonly<Vec3>,
  up: Readonly<Vec3>,
): number {
  let crossings = 0;
  let nearest = Infinity;
  const point = (corner: number): Vec3 => {
    const at = corners[corner] * 3;
    return [positions[at], positions[at + 1], positions[at + 2]];
  };
  for (let i = 0; i < corners.length; i += 3) {
    // Möller & Trumbore 1997.
    const a = point(i);
    const b = sub([0, 0, 0], point(i + 1), a);
    const c = sub([0, 0, 0], point(i + 2), a);
    const p = cross([0, 0, 0], up, c);
    const size = dot(b, p);
    if (Math.abs(size) < 1e-15) continue;
    const from = sub([0, 0, 0], place, a);
    const u = dot(from, p) / size;
    if (u < 0 || u > 1) continue;
    const q = cross([0, 0, 0], from, b);
    const v = dot(up, q) / size;
    if (v < 0 || u + v > 1) continue;
    const way = dot(c, q) / size;
    if (way <= 0) continue;
    crossings++;
    nearest = Math.min(nearest, way);
  }
  return crossings % 2 ? nearest : 0;
}
