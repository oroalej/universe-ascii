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

/** Megaparsecs that light covers in a billion years. */
const MPC_PER_GYR = (SPEED_OF_LIGHT_KMS * GYR) / MPC_KM;
/** The logarithm of the size of the universe, compared with today, up to which light is followed. */
const REACHES = { ahead: 12, back: -3 };
const STEPS = 6000;

/** Light on its way to or from here: billions of years, and distance on a map of the universe of today, Mpc. */
interface Travel {
  times: readonly number[];
  places: readonly number[];
}

function travel(reach: number): Travel {
  const times = [0];
  const places = [0];
  const h = reach / STEPS;
  for (let i = 0; i < STEPS; i++) {
    // Simpson's rule over one step.
    const [a, b, c] = [0, 0.5, 1].map((part) => {
      const size = Math.exp((i + part) * h);
      return { time: HUBBLE_TIME / growth(size), size };
    });
    const step = Math.abs(h) / 6;
    times.push(times[i] + step * (a.time + 4 * b.time + c.time));
    const way = (part: typeof a) => part.time / part.size;
    places.push(places[i] + MPC_PER_GYR * step * (way(a) + 4 * way(b) + way(c)));
  }
  return { times, places };
}
/** Light that leaves today. After 200 billion years it gets hardly any further. */
const leaving = travel(REACHES.ahead);
/** Light that arrives today. */
const arriving = travel(REACHES.back);

/** Reads `to` where `from` has a value. `atStart` is what one of the first is worth in the second. */
function lookUp(
  from: readonly number[],
  to: readonly number[],
  atStart: number,
  value: number,
): number {
  let [low, high] = [0, from.length - 1];
  if (value >= from[high]) return to[high];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (from[middle] <= value) low = middle;
    else high = middle;
  }
  // The ratio of the two is smooth down to zero.
  const [first, second] = [low, high].map((i) => (i === 0 ? atStart : to[i] / from[i]));
  const share = (value - from[low]) / (from[high] - from[low]);
  return value * (first + share * (second - first));
}

/**
 * How far light gets that leaves today, Mpc: to a place that is this far away today. Space grows while it is on its
 * way, so that it falls more and more behind.
 */
export const reachOf = (billionYears: number): number =>
  lookUp(leaving.times, leaving.places, MPC_PER_GYR, billionYears);

/** Light that leaves today never gets to anything that is further away than this today, Mpc. */
export const EVENT_HORIZON_MPC = leaving.places[STEPS];

/** Billions of years until light that leaves today is there. Infinite beyond the horizon. */
export const yearsToReach = (mpc: number): number =>
  mpc >= EVENT_HORIZON_MPC ? Infinity : lookUp(leaving.places, leaving.times, 1 / MPC_PER_GYR, mpc);

/** How far away the places are, Mpc today, whose light took this many billion years to us, and ours to them. */
export const distanceAfter = (billionYears: number): number =>
  lookUp(arriving.times, arriving.places, MPC_PER_GYR, billionYears);
/** The other way round, for places up to a redshift of 19. */
export const billionYearsFrom = (mpc: number): number =>
  lookUp(arriving.places, arriving.times, 1 / MPC_PER_GYR, mpc);
