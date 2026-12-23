import type { RotationModel } from '@/core/bodies/types.ts';
import type { Mat3 } from '@/core/math/mat3.ts';
import { earthBodyToIcrf } from '@/core/orientation/earth.ts';
import { iauBodyToIcrf } from '@/core/orientation/iau.ts';
import { tumblingBodyToIcrf } from '@/core/orientation/tumbling.ts';

/**
 * Rotation from body-fixed axes (x = prime meridian on the equator, z = north
 * pole, right-handed so longitude grows eastwards) to ICRF. Writes and returns `out`.
 */
export function bodyToIcrf(rotation: RotationModel, tdb: number, out: Mat3): Mat3 {
  switch (rotation.model) {
    case 'earth':
      return earthBodyToIcrf(tdb, out);
    case 'iau':
      return iauBodyToIcrf(rotation, tdb, out);
    case 'tumbling':
      return tumblingBodyToIcrf(rotation, tdb, out);
  }
}
