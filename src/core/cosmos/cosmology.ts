import { SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';

/**
 * How far away things are in a universe that grows: Planck Collaboration 2020, A&A 641, A6, table 2,
 * last column. Shares of matter and radiation, and the Hubble constant in km/s per Mpc.
 */
export const PLANCK = { hubble: 67.66, matter: 0.3111, radiation: 9.182e-5 } as const;
const DARK = 1 - PLANCK.matter - PLANCK.radiation;
/** Redshift of the oldest light: the same paper. */
export const LAST_SCATTERING = 1089.8;

/** Seconds in a billion years, and km in a megaparsec. */
const GYR = 3.15576e16;
export const MPC_KM = 3.085677581491367e19;
/** Billions of years that the universe would need to reach its size at today's pace. */
const HUBBLE_TIME = MPC_KM / PLANCK.hubble / GYR;

/** Pace of growth when the universe was `a` times its size today, in units of today's. */
const growth = (a: number): number =>
  Math.sqrt(PLANCK.radiation / a ** 4 + PLANCK.matter / a ** 3 + DARK);

/** Simpson's rule in the square root of `a`, which stays smooth down to the beginning. */
function integrate(from: number, to: number, f: (a: number) => number): number {
  const steps = 2000;
  const [start, end] = [Math.sqrt(from), Math.sqrt(to)];
  const h = (end - start) / steps;
  let sum = 0;
  for (let i = 0; i <= steps; i++) {
    const s = Math.max(start + i * h, 1e-7);
    sum += (i === 0 || i === steps ? 1 : i % 2 ? 4 : 2) * f(s * s) * 2 * s;
  }
  return (sum * h) / 3;
}

const sizeAt = (redshift: number): number => 1 / (1 + redshift);

/** Distance today to something with this redshift, Mpc. */
export const distanceTo = (redshift: number): number =>
  (SPEED_OF_LIGHT_KMS / PLANCK.hubble) *
  integrate(sizeAt(redshift), 1, (a) => 1 / (a * a * growth(a)));

/** Age of the universe when the light left, billions of years. */
export const ageAt = (redshift: number): number =>
  HUBBLE_TIME * integrate(0, sizeAt(redshift), (a) => 1 / (a * growth(a)));

/** How long the light was on its way, billions of years. */
export const lightTravelTime = (redshift: number): number => ageAt(0) - ageAt(redshift);

/** Distance today to the edge: nothing further away can have been seen by now, Mpc. */
export const HORIZON_MPC = distanceTo(Infinity);
/** Distance today to the places that sent the oldest light, Mpc. */
export const OLDEST_LIGHT_MPC = distanceTo(LAST_SCATTERING);

/** The redshift that belongs to a distance today in Mpc. */
export function redshiftAt(mpc: number): number {
  let [low, high] = [0, 1100];
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (distanceTo(middle) < mpc) low = middle;
    else high = middle;
  }
  return low;
}
