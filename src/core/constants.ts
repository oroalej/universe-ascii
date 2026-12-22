/** Physical and conventional constants. Lengths in km, time in seconds or days. */

/** IAU 2012 Resolution B2, exact. */
export const AU_KM = 149_597_870.7;
/** Speed of light, km/s, exact (SI). */
export const SPEED_OF_LIGHT_KMS = 299_792.458;
export const SECONDS_PER_DAY = 86_400;
export const DAYS_PER_JULIAN_YEAR = 365.25;
export const DAYS_PER_JULIAN_CENTURY = 36_525;
/** Julian date of the J2000.0 epoch (2000-01-01 12:00 TDB). */
export const J2000_JD = 2_451_545.0;
/** Newtonian constant of gravitation, CODATA 2018, km^3 kg^-1 s^-2. */
export const G_KM3_KG_S2 = 6.6743e-20;
/** Heliocentric gravitational parameter from DE440, km^3/s^2. */
export const GM_SUN = 132_712_440_041.279419;
/** Obliquity of the ecliptic at J2000.0, IAU 1976 value used by JPL ecliptic frames (84381.448"). */
export const OBLIQUITY_J2000_RAD = (84381.448 / 3600) * (Math.PI / 180);

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
