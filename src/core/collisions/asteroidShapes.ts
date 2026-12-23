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
