/**
 * How the light of an ellipsoid changes as it turns: Muinonen & Lumme 2015, A&A 584, A23, for a dark
 * surface on which light is scattered only once (Lommel-Seeliger).
 */

import { semiAxes } from '@/core/bodies/shape.ts';
import type { BodyDefinition, RotationModel } from '@/core/bodies/types.ts';
import { applyTranspose, identity } from '@/core/math/mat3.ts';
import { normalize, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';

/**
 * Light that gets to somebody, on a scale of its own.
 * @param axes half the widths of the ellipsoid
 * @param sun towards the Sun, on the axes of the body, of length 1
 * @param eye towards who looks
 */
export function lightOf(axes: Readonly<Vec3>, sun: Readonly<Vec3>, eye: Readonly<Vec3>): number {
  const [s, e] = [sun, eye].map((to) => to.map((part, i) => part / axes[i]));
  const lit = Math.hypot(...s);
  const seen = Math.hypot(...e);
  const cosine = s.reduce((sum, part, i) => sum + part * e[i], 0) / lit / seen;
  const angle = Math.acos(Math.min(1, Math.max(-1, cosine)));
  const both = Math.sqrt(lit ** 2 + seen ** 2 + 2 * lit * seen * cosine);
  const size = axes[0] * axes[1] * axes[2];
  if (angle < 1e-6) return (2 * size * lit * seen) / both;
  const turn = Math.atan2(seen * Math.sin(angle), lit + seen * cosine);
  const edge = Math.log(1 / Math.tan(turn / 2) / Math.tan((angle - turn) / 2));
  const phase =
    Math.cos(turn - angle) + Math.cos(turn) + Math.sin(turn) * Math.sin(turn - angle) * edge;
  return ((size * lit * seen) / both) * phase;
}

/**
 * The same for a body that turns, on ICRF axes.
 * @param toSun from the body, km
 * @param toEye from the body, km
 */
export function lightAt(
  { radius, rotation }: Pick<BodyDefinition, 'radius'> & { rotation: RotationModel },
  tdb: number,
  toSun: Readonly<Vec3>,
  toEye: Readonly<Vec3>,
): number {
  const axes = bodyToIcrf(rotation, tdb, identity());
  const own = (to: Readonly<Vec3>): Vec3 =>
    normalize([0, 0, 0], applyTranspose([0, 0, 0], axes, to));
  return lightOf(semiAxes(radius), own(toSun), own(toEye));
}

/** Steps on the scale of astronomers: 2.5 of them are ten times the light. */
export const magnitudesBelow = (light: number, brightest: number): number =>
  -2.5 * Math.log10(light / brightest);
