import type { RotationModel } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import { applyTranspose, identity, type Mat3 } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/bodyToIcrf.ts';

export interface SurfacePoint {
  /**
   * Latitude in degrees, north positive. For a direction it is the angle above
   * the equator: the planetocentric latitude of the point pierced by the line
   * from the centre, and equally the planetographic latitude of the point that
   * sees the (distant) target at the zenith.
   */
  lat: number;
  /** Longitude in degrees, east positive, -180 to 180. */
  lon: number;
}

/** Latitude and longitude of an ICRF direction, given the body's `bodyToIcrf` matrix. */
export function surfacePoint(toIcrf: Readonly<Mat3>, direction: Readonly<Vec3>): SurfacePoint {
  const [x, y, z] = applyTranspose([0, 0, 0], toIcrf, direction);
  return { lat: Math.atan2(z, Math.hypot(x, y)) / DEG, lon: Math.atan2(y, x) / DEG };
}

/** Point of the body below a target in ICRF direction `direction` (body to target, any length). */
export function subPoint(
  rotation: RotationModel,
  tdb: number,
  direction: Readonly<Vec3>,
): SurfacePoint {
  return surfacePoint(bodyToIcrf(rotation, tdb, identity()), direction);
}

/** Sub-solar point. `toSun` is the ICRF vector from the body to the Sun. */
export const subsolarPoint = subPoint;

/** Height over the reference ellipsoid of a point `distance` from the centre, km. */
export function heightAbove(
  centricLat: number,
  distance: number,
  { equatorial: a, polar: b }: { equatorial: number; polar: number },
): number {
  const lat = centricLat * DEG;
  return distance - (a * b) / Math.hypot(b * Math.cos(lat), a * Math.sin(lat));
}

/** Converts the latitude of a surface point from planetocentric to planetographic, degrees. */
export function planetographicLatitude(
  centricLat: number,
  radius: { equatorial: number; polar: number },
): number {
  const ratio = radius.equatorial / radius.polar;
  const lat = centricLat * DEG;
  // atan2 form stays finite at the poles.
  return Math.atan2(Math.sin(lat) * ratio * ratio, Math.cos(lat)) / DEG;
}
