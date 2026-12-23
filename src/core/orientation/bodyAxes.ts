import type { BodyDefinition } from '@/core/bodies/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { identity, type Mat3, multiply } from '@/core/math/mat3.ts';
import { bodyToIcrf } from '@/core/orientation/bodyToIcrf.ts';

/**
 * Axes that turn with a body, as columns on ecliptic axes: x through the prime meridian on the
 * equator, z through the north pole. A body whose rotation is unknown stands still.
 */
export const bodyAxes = ({ rotation }: Pick<BodyDefinition, 'rotation'>, tdb: number): Mat3 =>
  rotation ? multiply(ICRF_TO_ECLIPTIC, bodyToIcrf(rotation, tdb, identity())) : identity();
