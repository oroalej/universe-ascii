import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, dot, sub, type Vec3 } from '@/core/math/vec3.ts';
import { fallBetween } from '@/core/physics/lambert.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';
import type { NearId } from '@/core/trip/goals.ts';

/**
 * The flight of a real spacecraft to another planet: one push at the Earth, and then it only falls around the Sun
 * until the planet is there. Out of all days until the Earth and the planet stand the same way again, this takes the
 * one that needs the least push, on a way of less than half a turn around the Sun.
 */
export interface Coast {
  /** TDB days since J2000. */
  leaves: number;
  arrives: number;
  /** Its ellipse around the Sun, on ecliptic axes, as it leaves. */
  orbit: OsculatingOrbit;
  /** How fast it leaves the Earth behind, and how fast it gets to the planet, km/s on ecliptic axes. */
  departure: Vec3;
  arrival: Vec3;
}

const NORTH: Readonly<Vec3> = [0, 0, 1];
const YEAR = 365.25;
/** Far enough ahead for one good day at every planet: Mars takes 26 months to come by again. */
const synodic = (period: number): number => Math.max(400, 1 / Math.abs(1 / YEAR - 1 / period));

/** Half an ellipse that touches both orbits (Hohmann 1925), days. */
const halfWay = (period: number): number =>
  (YEAR / 2) * ((1 + (period / YEAR) ** (2 / 3)) / 2) ** 1.5;
/** Shortest and longest flights that are looked at, as a share of that. */
const FLIGHTS = [0.3, 1.25] as const;
/** Steps in between: of the day it leaves, and of how long it flies. */
const GRID = [52, 28] as const;
/** Ways of more than 175 degrees are left out: next to half a turn, a small tilt of one orbit turns a way upright. */
const HALF_TURN = Math.sin(5 * DEG);

/** Where a value is at its lowest between two others, by the golden section. */
function lowest(valueAt: (x: number) => number, from: number, to: number): number {
  const part = (Math.sqrt(5) - 1) / 2;
  let [low, high] = [from, to];
  let [a, b] = [high - part * (high - low), low + part * (high - low)];
  let [atA, atB] = [valueAt(a), valueAt(b)];
  for (let i = 0; i < 24; i++) {
    if (atA <= atB) {
      [high, b, atB] = [b, a, atA];
      a = high - part * (high - low);
      atA = valueAt(a);
    } else {
      [low, a, atA] = [a, b, atB];
      b = low + part * (high - low);
      atB = valueAt(b);
    }
  }
  return atA < atB ? a : b;
}

/** How long a planet takes around the Sun, days. Null without data. */
function periodOf(system: SolarSystem, id: NearId, today: number): number | null {
  const state = aroundSun(system, id, today);
  const orbit = state && osculatingOrbit(state, GM_SUN);
  return orbit && orbit.periodDays;
}

/** For how many days ahead the planets have to be known. Null without data for today. */
export function daysAhead(system: SolarSystem, id: NearId, today: number): number | null {
  const period = periodOf(system, id, today);
  return period && synodic(period) + FLIGHTS[1] * halfWay(period);
}

/** From the Sun on ecliptic axes. Planets stand for their systems. Null without data. */
export function aroundSun(system: SolarSystem, id: string, tdb: number): StateVector | null {
  const [sun, own] = [createState(), createState()];
  if (!system.stateAt('sun', tdb, sun) || !system.barycenterStateAt(id, tdb, own)) return null;
  const to = (a: Vec3, b: Vec3): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], a, b));
  return {
    position: to(own.position, sun.position),
    velocity: to(own.velocity, sun.velocity),
  };
}

/** Null without data. */
export function coastTo(system: SolarSystem, id: NearId, today: number): Coast | null {
  const period = periodOf(system, id, today);
  if (period === null) return null;
  const known = new Map<string, StateVector | null>();
  const state = (of: string, tdb: number): StateVector | null => {
    const key = `${of}${tdb}`;
    let found = known.get(key);
    if (found === undefined) known.set(key, (found = aroundSun(system, of, tdb)));
    return found;
  };
  let missing = false;
  /** The square of the speed that is left once the Earth is behind, km2/s2. Endless for a way that is not wanted. */
  const push = (leaves: number, days: number): number => {
    const [home, there] = [state('earth', leaves), state(id, leaves + days)];
    if (!home || !there) {
      missing = true;
      return Infinity;
    }
    const [a, b] = [home.position, there.position];
    if ((a[0] * b[1] - a[1] * b[0]) / Math.hypot(a[0], a[1]) < HALF_TURN * Math.hypot(b[0], b[1])) {
      return Infinity;
    }
    const way = fallBetween(a, b, days * SECONDS_PER_DAY, NORTH, GM_SUN);
    return way ? distance(way.start, home.velocity) ** 2 : Infinity;
  };

  // All days first, and then closer around the best one.
  const usual = halfWay(period);
  const [step, longer] = [synodic(period) / GRID[0], ((FLIGHTS[1] - FLIGHTS[0]) * usual) / GRID[1]];
  let best = { leaves: today, days: usual, needs: Infinity };
  for (let i = 0; i <= GRID[0]; i++) {
    for (let k = 0; k <= GRID[1]; k++) {
      const [leaves, days] = [today + i * step, FLIGHTS[0] * usual + k * longer];
      const needs = push(leaves, days);
      if (needs < best.needs) best = { leaves, days, needs };
    }
  }
  let { leaves, days } = best;
  for (let round = 0; round < 6; round++) {
    const [day, usually] = [leaves, days];
    /** How long the flight takes that needs the least push on a day. */
    const flightOn = (on: number): number =>
      lowest((take) => push(on, take), usually - 1.5 * longer, usually + 1.5 * longer);
    leaves = lowest(
      (on) => push(on, flightOn(on)),
      Math.max(today, day - 1.5 * step),
      day + 1.5 * step,
    );
    days = flightOn(leaves);
    // The good days lie in a long valley, which may lead on from here.
    if (Math.abs(days - usually) < longer && Math.abs(leaves - day) < step) break;
  }
  if (missing || push(leaves, days) === Infinity) return null;

  const [home, there] = [state('earth', leaves)!, state(id, leaves + days)!];
  const way = fallBetween(
    ...([home.position, there.position, days * SECONDS_PER_DAY, NORTH, GM_SUN] as const),
  )!;
  const orbit = osculatingOrbit({ position: home.position, velocity: way.start }, GM_SUN);
  if (!orbit) return null;
  return {
    ...{ leaves, arrives: leaves + days, orbit },
    departure: sub([0, 0, 0], way.start, home.velocity),
    arrival: sub([0, 0, 0], way.end, there.velocity),
  };
}

const GM_EARTH = gmOf('earth');
/** A low orbit, where a spacecraft waits before it leaves: 200 km up. In km from the middle of the Earth. */
export const LOW_ORBIT = bodyById('earth')!.radius.equatorial + 200;

/** How fast it goes there, km/s. */
export const ORBIT_SPEED = Math.sqrt(GM_EARTH / LOW_ORBIT);

/** By how much it has to speed up from a low orbit, km/s. */
export const pushFromOrbit = ({ departure }: Coast): number =>
  Math.sqrt(dot(departure, departure) + (2 * GM_EARTH) / LOW_ORBIT) - ORBIT_SPEED;

/** Where an ellipse leads after some time, km from what it goes around. */
export function placeAfter(orbit: OsculatingOrbit, seconds: number): Vec3 {
  const { eccentricity: e, eccentricAnomaly: start, center, major, minor } = orbit;
  const mean =
    start - e * Math.sin(start) + (2 * Math.PI * seconds) / (orbit.periodDays * SECONDS_PER_DAY);
  // Kepler's equation, by Newton's method from a start that always leads to it.
  let anomaly = mean + e * Math.sin(mean) + (e * e * Math.sin(2 * mean)) / 2;
  for (let step = 0; step < 30; step++) {
    const off = anomaly - e * Math.sin(anomaly) - mean;
    anomaly -= off / (1 - e * Math.cos(anomaly));
    if (Math.abs(off) < 1e-15) break;
  }
  const [c, s] = [Math.cos(anomaly), Math.sin(anomaly)];
  return [0, 1, 2].map((i) => center[i] + major[i] * c + minor[i] * s) as Vec3;
}
