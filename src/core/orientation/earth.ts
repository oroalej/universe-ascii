import { DAYS_PER_JULIAN_CENTURY, DEG, TAU } from '@/core/constants.ts';
import { multiply, rotationX, rotationZ, type Mat3 } from '@/core/math/mat3.ts';
import { nutation } from '@/core/orientation/nutation.ts';
import { ut1Days } from '@/core/time/scales.ts';

const ARCSEC = DEG / 3600;

function poly(t: number, c: readonly number[]): number {
  let sum = 0;
  for (let i = c.length - 1; i >= 0; i--) sum = sum * t + c[i];
  return sum;
}

/**
 * Fukushima-Williams angles of the IAU 2006 (P03) precession, arcseconds,
 * including the ICRS frame bias (Hilton et al. 2006; Capitaine & Wallace 2006).
 */
const GAMMA_BAR = [-0.052928, 10.556378, 0.4932044, -0.00031238, -0.000002788, 0.000000026];
const PHI_BAR = [84381.412819, -46.811016, 0.0511268, 0.00053289, -0.00000044, -0.0000000176];
const PSI_BAR = [-0.041775, 5038.481484, 1.5584175, -0.00018522, -0.000026452, -0.0000000148];
const MEAN_OBLIQUITY = [84381.406, -46.836769, -0.0001831, 0.0020034, -0.000000576, -0.0000000434];
/** Greenwich mean sidereal time minus Earth rotation angle, IAU 2006, arcseconds. */
const GMST_MINUS_ERA = [0.014506, 4612.156534, 1.3915817, -0.00000044, -0.000029956, -0.0000000368];

const wrap = (angle: number): number => ((angle % TAU) + TAU) % TAU;

/** Earth rotation angle (IAU 2000), radians, from UT1 days since J2000.0. */
export function earthRotationAngle(ut1: number): number {
  // The whole turns are dropped before multiplying to keep all the digits.
  return wrap(TAU * ((ut1 % 1) + 0.779057273264 + 0.00273781191135448 * ut1));
}

/** Greenwich mean sidereal time (IAU 2006), radians. Arguments in days since J2000.0. */
export function greenwichMeanSiderealTime(ut1: number, tdb: number): number {
  const t = tdb / DAYS_PER_JULIAN_CENTURY;
  return wrap(earthRotationAngle(ut1) + poly(t, GMST_MINUS_ERA) * ARCSEC);
}

/** Greenwich apparent sidereal time, radians. */
export function greenwichApparentSiderealTime(ut1: number, tdb: number): number {
  const t = tdb / DAYS_PER_JULIAN_CENTURY;
  return wrap(greenwichMeanSiderealTime(ut1, tdb) + equationOfEquinoxes(t));
}

function equationOfEquinoxes(t: number): number {
  const { dpsi, node } = nutation(t);
  const complementary = (0.00264096 * Math.sin(node) + 0.00006352 * Math.sin(2 * node)) * ARCSEC;
  return dpsi * Math.cos(poly(t, MEAN_OBLIQUITY) * ARCSEC) + complementary;
}

/**
 * Earth-fixed axes (x at Greenwich on the equator, z at the north pole) to ICRF.
 * Polar motion (under 0.6") is neglected, so the pole is the celestial
 * intermediate pole. `ut1` can be passed when a better value than `ut1Days` is known.
 */
export function earthBodyToIcrf(tdb: number, out: Mat3, ut1 = ut1Days(tdb)): Mat3 {
  return trueEquatorToIcrf(tdb, greenwichApparentSiderealTime(ut1, tdb), out);
}

/**
 * Axes of the SGP4 orbit model (TEME: true equator of date, x at the mean equinox) to ICRF.
 * Follows Vallado et al. 2006, "Revisiting Spacetrack Report #3", AIAA 2006-6753, appendix C.
 */
export function temeToIcrf(tdb: number, out: Mat3): Mat3 {
  return trueEquatorToIcrf(tdb, equationOfEquinoxes(tdb / DAYS_PER_JULIAN_CENTURY), out);
}

/** Axes on the true equator of date, turned east from the true equinox by `angle`, to ICRF. */
function trueEquatorToIcrf(tdb: number, angle: number, out: Mat3): Mat3 {
  const t = tdb / DAYS_PER_JULIAN_CENTURY;
  const { dpsi, deps } = nutation(t);
  // Inverse of the bias-precession-nutation matrix, read right to left: spin
  // to the true equinox, tilt to the ecliptic, back to the ICRF.
  let m = rotationZ(angle);
  m = multiply(rotationX(-poly(t, MEAN_OBLIQUITY) * ARCSEC - deps), m);
  m = multiply(rotationZ(-poly(t, PSI_BAR) * ARCSEC - dpsi), m);
  m = multiply(rotationX(poly(t, PHI_BAR) * ARCSEC), m);
  m = multiply(rotationZ(poly(t, GAMMA_BAR) * ARCSEC), m);
  for (let i = 0; i < 9; i++) out[i] = m[i];
  return out;
}
