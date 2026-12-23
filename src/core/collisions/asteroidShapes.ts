import { applyTranspose, type Mat3 } from '@/core/math/mat3.ts';
import { cross, dot, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';

/** The ground of an asteroid: points in metres on its own axes, and triangles that run counterclockwise. */
export interface AsteroidShape {
  points: Float32Array;
  corners: Uint16Array;
}

/** Steps of the numbers in the file, m. */
const STEP = 0.02;

/** Reads Didymos and Dimorphos from the file that tools/collisions/asteroids.py makes. */
export function parseAsteroids(
  data: ArrayBuffer,
): [didymos: AsteroidShape, dimorphos: AsteroidShape] {
  let at = 0;
  const next = (): AsteroidShape => {
    const [points, triangles] = new Uint32Array(data, at, 2);
    at += 8;
    const steps = new Int16Array(data, at, 3 * points);
    // Every list ends on a multiple of four bytes.
    at += 4 * Math.ceil((6 * points) / 4);
    const corners = new Uint16Array(data, at, 3 * triangles);
    at += 4 * Math.ceil((6 * triangles) / 4);
    return { points: Float32Array.from(steps, (value) => value * STEP), corners };
  };
  return [next(), next()];
}

const point = ({ points }: AsteroidShape, i: number): Vec3 => [
  points[3 * i],
  points[3 * i + 1],
  points[3 * i + 2],
];

/** The ground below a direction: how far it is from the middle, m, and which way it faces there. */
export function groundOf(shape: AsteroidShape, way: Readonly<Vec3>): { away: number; up: Vec3 } {
  const { corners } = shape;
  let best = { away: 0, up: [...way] as Vec3 };
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => point(shape, corners[i + k]));
    if (dot(a, way) <= 0) continue;
    // Moeller and Trumbore: where a line from the middle goes through the triangle.
    const [ab, ac] = [sub([0, 0, 0], b, a), sub([0, 0, 0], c, a)];
    const p = cross([0, 0, 0], way, ac);
    const det = dot(ab, p);
    if (Math.abs(det) < 1e-9) continue;
    const u = -dot(a, p) / det;
    if (u < 0 || u > 1) continue;
    const q = cross([0, 0, 0], [-a[0], -a[1], -a[2]], ab);
    const v = dot(way, q) / det;
    if (v < 0 || u + v > 1) continue;
    const away = dot(ac, q) / det;
    if (away > best.away) best = { away, up: normalize([0, 0, 0], cross([0, 0, 0], ab, ac)) };
  }
  return best;
}

/** A square of ground around a place, on axes with z straight up from there: how high it is, m. */
export type Heights = (east: number, north: number) => number;

/** Steps between the heights that are kept, m. */
const HEIGHT_STEP = 0.75;

/**
 * Heights of the ground around a place, with the edges of the triangles rounded off.
 * @param axes east, north and up at the place as columns, on the axes of the asteroid
 * @param reach half the side of the square, m
 */
export function heightsAround(
  shape: AsteroidShape,
  at: Readonly<Vec3>,
  axes: Readonly<Mat3>,
  reach: number,
): Heights {
  const { points, corners } = shape;
  const side = 2 * Math.ceil(reach / HEIGHT_STEP) + 1;
  const half = (side - 1) / 2;
  let heights = new Float64Array(side * side).fill(-Infinity);
  // Every corner in steps from the lower left one, and its height.
  const spots = Array.from({ length: points.length / 3 }, (_, i) => {
    const spot = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], point(shape, i), at));
    return [spot[0] / HEIGHT_STEP + half, spot[1] / HEIGHT_STEP + half, spot[2]] as const;
  });
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [spots[corners[i]], spots[corners[i + 1]], spots[corners[i + 2]]];
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    // The far side of the asteroid looks away.
    if (area <= 0) continue;
    const range = (k: 0 | 1) => [
      Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]))),
      Math.min(side - 1, Math.floor(Math.max(a[k], b[k], c[k]))),
    ];
    const [[left, right], [low, high]] = [range(0), range(1)];
    for (let y = low; y <= high; y++) {
      for (let x = left; x <= right; x++) {
        const v = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area;
        const w = ((a[0] - x) * (b[1] - y) - (b[0] - x) * (a[1] - y)) / area;
        if (v < 0 || w < 0 || v + w > 1) continue;
        const height = a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w;
        heights[y * side + x] = Math.max(heights[y * side + x], height);
      }
    }
  }
  const kept = (x: number, y: number) => {
    const height =
      heights[Math.min(side - 1, Math.max(0, y)) * side + Math.min(side - 1, Math.max(0, x))];
    return Number.isFinite(height) ? height : 0;
  };
  for (let round = 0; round < 2; round++) {
    heights = Float64Array.from(heights, (_, i) => {
      const [x, y] = [i % side, Math.floor(i / side)];
      return (
        (4 * kept(x, y) + kept(x - 1, y) + kept(x + 1, y) + kept(x, y - 1) + kept(x, y + 1)) / 8
      );
    });
  }
  return (east, north) => {
    const [x, y] = [east / HEIGHT_STEP + half, north / HEIGHT_STEP + half];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - i, y - j];
    return (
      (kept(i, j) * (1 - u) + kept(i + 1, j) * u) * (1 - v) +
      (kept(i, j + 1) * (1 - u) + kept(i + 1, j + 1) * u) * v
    );
  };
}
