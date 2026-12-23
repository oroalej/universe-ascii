import { addScaled, cross, dot, length, type Vec3 } from '@/core/math/vec3.ts';

/**
 * The way that something falls from one place to another in a given time: Lambert's problem, with the universal
 * variables of Bate, Mueller & White, "Fundamentals of Astrodynamics" (1971), section 5.3.
 */

const FULL_TURN = 4 * Math.PI ** 2;

/** Stumpff's functions C and S. */
function stumpff(z: number): readonly [c: number, s: number] {
  if (Math.abs(z) < 1e-4) return [1 / 2 - z / 24 + z ** 2 / 720, 1 / 6 - z / 120 + z ** 2 / 5040];
  const root = Math.sqrt(Math.abs(z));
  return z > 0
    ? [(1 - Math.cos(root)) / z, (root - Math.sin(root)) / root ** 3]
    : [(1 - Math.cosh(root)) / z, (Math.sinh(root) - root) / root ** 3];
}

/**
 * The speeds at both ends, km/s, for less than one turn around the middle. Null where the plane of the way is not
 * known, because both places and the middle are on one line.
 * @param north the way goes around counterclockwise, seen from there
 * @param mu GM of what it falls around, km^3/s^2
 */
export function fallBetween(
  from: Readonly<Vec3>,
  to: Readonly<Vec3>,
  seconds: number,
  north: Readonly<Vec3>,
  mu: number,
): { start: Vec3; end: Vec3 } | null {
  const [r1, r2] = [length(from), length(to)];
  const normal = cross([0, 0, 0], from, to);
  const cosine = dot(from, to) / (r1 * r2);
  const sine = (Math.sign(dot(normal, north)) * length(normal)) / (r1 * r2);
  const a = sine * Math.sqrt((r1 * r2) / (1 - cosine));
  if (!(Math.abs(a) > 1e-6 * Math.sqrt(r1 * r2))) return null;

  const heightAt = (c: number, s: number, z: number) => r1 + r2 + (a * (z * s - 1)) / Math.sqrt(c);
  // The time grows with z, up to a full turn.
  let [low, high] = [-FULL_TURN, FULL_TURN];
  let y = 0;
  for (let step = 0; step < 60; step++) {
    const z = (low + high) / 2;
    const [c, s] = stumpff(z);
    y = heightAt(c, s, z);
    const time = y > 0 ? ((y / c) ** 1.5 * s + a * Math.sqrt(y)) / Math.sqrt(mu) : 0;
    if (time < seconds) low = z;
    else high = z;
  }
  if (!(y > 0)) return null;
  const f = 1 - y / r1;
  const g = a * Math.sqrt(y / mu);
  const slope = 1 - y / r2;
  const start = addScaled([0, 0, 0], to, from, -f);
  const end = addScaled([0, 0, 0], [to[0] * slope, to[1] * slope, to[2] * slope], from, -1);
  return {
    start: [start[0] / g, start[1] / g, start[2] / g],
    end: [end[0] / g, end[1] / g, end[2] / g],
  };
}
