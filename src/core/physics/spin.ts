import type { RotationModel } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { identity } from '@/core/math/mat3.ts';
import { dot, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';

/** Earth's sidereal rotation period in days, IERS Conventions 2010. */
const EARTH_ROTATION_DAYS = 0.99726966323716;

/**
 * Sidereal rotation period in days; negative for a spin opposite to the IAU north pole's sense. For a body that
 * tumbles, the time in which its axis goes around once.
 */
export function rotationPeriodDays(rotation: RotationModel): number {
  if (rotation.model === 'tumbling') return rotation.hours / 24;
  return rotation.model === 'earth' ? EARTH_ROTATION_DAYS : 360 / rotation.w[1];
}

/**
 * Angle between the spin axis and the orbit's normal, degrees. Bodies that spin backwards about
 * their IAU north pole (Venus, Uranus) come out above 90 degrees, the usual convention.
 */
export function axialTilt(
  rotation: RotationModel,
  tdb: number,
  orbitNormal: Readonly<Vec3>,
): number {
  const m = bodyToIcrf(rotation, tdb, identity());
  const sense = Math.sign(rotationPeriodDays(rotation));
  const spin: Vec3 = [m[2] * sense, m[5] * sense, m[8] * sense];
  return Math.acos(Math.min(1, Math.max(-1, dot(spin, orbitNormal)))) / DEG;
}
