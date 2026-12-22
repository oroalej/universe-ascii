import type { StateVector } from '@/core/ephemeris/types.ts';
import { dot, length, type Vec3 } from '@/core/math/vec3.ts';

const STEPS = 60;

/** Stumpff's functions c0 to c3. */
function stumpff(x: number): [number, number, number, number] {
  if (Math.abs(x) < 1e-3) {
    const c2 = 1 / 2 - x / 24 + (x * x) / 720;
    const c3 = 1 / 6 - x / 120 + (x * x) / 5040;
    return [1 - x * c2, 1 - x * c3, c2, c3];
  }
  const root = Math.sqrt(Math.abs(x));
  const [c, s] =
    x > 0 ? [Math.cos(root), Math.sin(root) / root] : [Math.cosh(root), Math.sinh(root) / root];
  return [c, s, (1 - c) / x, (1 - s) / x];
}

/**
 * Where something is after `seconds` if only one mass at the origin acts on it. Works for every
 * path: ellipses, hyperbolas, and with a negative `mu` also for a push instead of a pull. Kepler's
 * equation in universal variables; see Danby 1988, Fundamentals of Celestial Mechanics, 6.9.
 * @param mu GM of the mass, km^3/s^2
 */
export function coast(start: Readonly<StateVector>, mu: number, seconds: number): StateVector {
  const { position: p, velocity: v } = start;
  const r0 = length(p);
  const outward = dot(p, v);
  const alpha = (2 * mu) / r0 - dot(v, v);
  // Elapsed time only grows with s, because its slope is the distance. So the root can be fenced in.
  let s = seconds / r0;
  let low = -Infinity;
  let high = Infinity;
  let g1 = 0;
  let g2 = 0;
  let g3 = 0;
  let r = r0;
  for (let i = 0; i < STEPS; i++) {
    const [c0, c1, c2, c3] = stumpff(alpha * s * s);
    g1 = s * c1;
    g2 = s * s * c2;
    g3 = s * s * s * c3;
    r = r0 * c0 + outward * g1 + mu * g2;
    const miss = r0 * g1 + outward * g2 + mu * g3 - seconds;
    if (Math.abs(miss) <= 1e-12 * Math.abs(seconds)) break;
    if (miss > 0) high = s;
    else low = s;
    let next = s - miss / r;
    if (!(next > low && next < high)) {
      next = Number.isFinite(low + high) ? (low + high) / 2 : s - Math.sign(miss) * Math.abs(s);
    }
    if (next === s) break;
    s = next;
  }
  const f = 1 - (mu * g2) / r0;
  const g = seconds - mu * g3;
  const df = (-mu * g1) / (r * r0);
  const dg = 1 - (mu * g2) / r;
  const mix = (a: number, b: number) => p.map((value, i) => a * value + b * v[i]) as Vec3;
  return { position: mix(f, g), velocity: mix(df, dg) };
}
