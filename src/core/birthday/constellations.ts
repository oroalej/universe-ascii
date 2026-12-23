import data from '@/core/birthday/constellations.json';
import { DEG } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * The official borders between the constellations: Roman 1987, PASP 99, 695, "Identification of a
 * constellation from a position". They run along the directions of the equator of 1875.
 */
type Border = readonly [fromHour: number, toHour: number, south: number, short: string];
const borders = data.borders as unknown as readonly Border[];
const names = data.names as Readonly<Record<string, string>>;

/** Centuries from J2000 to the start of 1875. */
const T = (2_405_889.258_55 - 2_451_545) / 36_525;
/** Precession angles from J2000: Lieske et al. 1977, A&A 58, 1, eq. 7, arcseconds. */
const ZETA = (2306.2181 * T + 0.30188 * T ** 2 + 0.017998 * T ** 3) * (DEG / 3600);
const Z = (2306.2181 * T + 1.09468 * T ** 2 + 0.018203 * T ** 3) * (DEG / 3600);
const THETA = (2004.3109 * T - 0.42665 * T ** 2 - 0.041833 * T ** 3) * (DEG / 3600);

/** Right ascension in hours and declination in degrees, on the axes of 1875. */
function on1875([x, y, z]: Readonly<Vec3>): { hours: number; dec: number } {
  const size = Math.hypot(x, y, z);
  const ra = Math.atan2(y, x) + ZETA;
  const cosDec = Math.hypot(x, y) / size;
  const sinDec = z / size;
  const a = cosDec * Math.sin(ra);
  const b = Math.cos(THETA) * cosDec * Math.cos(ra) - Math.sin(THETA) * sinDec;
  const c = Math.sin(THETA) * cosDec * Math.cos(ra) + Math.cos(THETA) * sinDec;
  const hours = ((Math.atan2(a, b) + Z) / DEG / 15 + 48) % 24;
  return { hours, dec: Math.atan2(c, Math.hypot(a, b)) / DEG };
}

/** The constellation in a direction seen from the Earth, on ICRF axes. */
export function constellationAt(direction: Readonly<Vec3>): string {
  const { hours, dec } = on1875(direction);
  const found = borders.find(([from, to, south]) => dec >= south && hours >= from && hours < to);
  // The list ends with a row for everything around the south pole.
  return names[(found ?? borders[borders.length - 1])[3]];
}
