import { DEG, OBLIQUITY_J2000_RAD } from '@/core/constants.ts';
import { rotationX, type Mat3, transpose } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Ecliptic J2000 axes expressed in ICRF: icrf = ECLIPTIC_TO_ICRF * ecliptic. */
export const ECLIPTIC_TO_ICRF: Readonly<Mat3> = rotationX(OBLIQUITY_J2000_RAD);
export const ICRF_TO_ECLIPTIC: Readonly<Mat3> = transpose(ECLIPTIC_TO_ICRF);

/**
 * Galactic axes (x towards the galactic centre, y along rotation, z to the north
 * galactic pole) to ICRF. Hipparcos definition, ESA SP-1200 vol. 1, eq. 1.5.11.
 */
export const GALACTIC_TO_ICRF: Readonly<Mat3> = transpose([
  -0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.44482963, 0.7469822445,
  -0.867666149, -0.1980763734, 0.4559837762,
]);

/** Unit vector for a longitude and latitude in degrees. */
export function direction(longitude: number, latitude: number): Vec3 {
  const cosLat = Math.cos(latitude * DEG);
  return [
    cosLat * Math.cos(longitude * DEG),
    cosLat * Math.sin(longitude * DEG),
    Math.sin(latitude * DEG),
  ];
}
