import type { Vec3 } from '@/core/math/vec3.ts';

/** Lengths here are in equatorial radii of the Earth. */
export const EARTH_RADIUS_KM = 6378.137;

/** An ordinary day at the Earth: pressure in nPa, north-south magnetic field in nT. */
export const QUIET_WIND = { speed: 400, pressure: 2, fieldNorth: 0, machNumber: 8 };

/**
 * Edge of the Earth's magnetic field, where it holds off the solar wind. Shue et al. 1998, JGR 103,
 * 17691, fitted to crossings by satellites.
 */
export function magnetopause({ pressure, fieldNorth }: typeof QUIET_WIND): {
  nose: number;
  flare: number;
} {
  return {
    nose: (10.22 + 1.29 * Math.tanh(0.184 * (fieldNorth + 8.14))) * pressure ** (-1 / 6.6),
    flare: (0.58 - 0.007 * fieldNorth) * (1 + 0.024 * Math.log(pressure)),
  };
}

const quiet = magnetopause(QUIET_WIND);
export const MAGNETOPAUSE_NOSE = quiet.nose;
export const MAGNETOPAUSE_FLARE = quiet.flare;

/** @param angle from the direction the wind comes from, radians */
export const magnetopauseAt = (angle: number): number =>
  quiet.nose * (2 / (1 + Math.cos(angle))) ** quiet.flare;

/** Distance to the front of the bow shock: Farris & Russell 1994, JGR 99, 17681. */
export const BOW_SHOCK_NOSE = (() => {
  const gamma = 5 / 3;
  const m2 = QUIET_WIND.machNumber ** 2;
  return quiet.nose * (1 + (1.1 * ((gamma - 1) * m2 + 2)) / ((gamma + 1) * (m2 - 1)));
})();

/** Distance of the bow shock from the axis, at `x` towards the Sun. Same source. */
export function bowShockAt(x: number): number {
  const behind = x - BOW_SHOCK_NOSE;
  return Math.sqrt(Math.max(0, 0.04 * behind * behind - 45.3 * behind));
}

/**
 * Unit vector towards where the solar wind seems to come from. The Earth runs across it at 30 km/s,
 * which tilts the wind by about four degrees, like rain on a moving car.
 * @param fromSun unit vector from the Sun to the Earth
 * @param velocity of the Earth around the Sun, km/s
 */
export function windwardOf(fromSun: Readonly<Vec3>, velocity: Readonly<Vec3>): Vec3 {
  const { speed } = QUIET_WIND;
  const [x, y, z] = [0, 1, 2].map((i) => velocity[i] - fromSun[i] * speed);
  const size = Math.hypot(x, y, z);
  return [x / size, y / size, z / size];
}
