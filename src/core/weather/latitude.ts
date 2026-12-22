import { DEG } from '@/core/constants.ts';

/**
 * Flattened planets have three kinds of latitude. Published tables give the slope of the ground
 * (planetographic) or the angle at the centre (planetocentric). A sphere that is squeezed into
 * shape, as the scene draws them, has the one in between (parametric).
 */
export interface Flattened {
  equatorial: number;
  polar: number;
}

/** Slope of the ground to the angle at the centre, degrees. */
export const centricLatitude = (graphic: number, { equatorial, polar }: Flattened): number =>
  Math.atan((polar / equatorial) ** 2 * Math.tan(graphic * DEG)) / DEG;

/** The angle at the centre to the latitude on the sphere before it is squeezed, degrees. */
export const parametricLatitude = (centric: number, { equatorial, polar }: Flattened): number =>
  Math.atan((equatorial / polar) * Math.tan(centric * DEG)) / DEG;

/** Eastward wind in m/s to degrees of longitude per day. */
export function degreesPerDay(speed: number, centric: number, size: Flattened): number {
  const lat = centric * DEG;
  const { equatorial: a, polar: b } = size;
  const radius = (a * b) / Math.hypot(b * Math.cos(lat), a * Math.sin(lat));
  return (speed * 86.4) / (radius * Math.cos(lat)) / DEG;
}
