import type { RotationModel } from '@/core/bodies/types.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { earthBodyToIcrf } from '@/core/orientation/earth.ts';
import { iauBodyToIcrf } from '@/core/orientation/iau.ts';

/**
 * Rotation from body-fixed axes (x = prime meridian on the equator, z = north
 * pole, right-handed so longitude grows eastwards) to ICRF. Writes and returns `out`.
 */
export function bodyToIcrf(rotation: RotationModel, tdb: number, out: Mat3): Mat3 {
  return rotation.model === 'earth' ? earthBodyToIcrf(tdb, out) : iauBodyToIcrf(rotation, tdb, out);
}
