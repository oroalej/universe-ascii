import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { DEG, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import type { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { fallBetween } from '@/core/physics/lambert.ts';
import { osculatingOrbit, type OsculatingOrbit } from '@/core/physics/orbit.ts';
import type { NearId } from '@/core/trip/goals.ts';

/**
 * The flight of a real spacecraft to another planet: one push at the Earth, and then it only falls around the Sun
 * until the planet is there, on a way of less than half a turn. The good days to leave come again each time that the
 * Earth and the planet stand the same way. Out of the next ones, this takes the first that is about as good as the best.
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
/**
 * Far enough ahead for one good day at every planet, with some room: Mars takes 26 months to come by again. Mercury
 * does so three times a year, but on some of them it is far off the plane in which the Earth moves.
 */
const lookAhead = (period: number): number =>
  1.15 * Math.max(365, 1 / Math.abs(1 / YEAR - 1 / period));
/** Low points of the push that are closer to each other belong to one launch window, days. */
const WINDOW = 60;
/** Up to so much of the least push, a day is still taken for a good one. */
const AS_GOOD = { today: 1.01, later: 1.05 } as const;

/** Half an ellipse that touches both orbits (Hohmann 1925), days. */
const halfWay = (period: number): number =>
  (YEAR / 2) * ((1 + (period / YEAR) ** (2 / 3)) / 2) ** 1.5;
/** Shortest and longest flights that are looked at, as a share of that. */
const FLIGHTS = [0.3, 1.25] as const;
/** Steps in between: of the day it leaves, and of how long it flies. */
const GRID = [60, 28] as const;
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
  return period && lookAhead(period) + FLIGHTS[1] * halfWay(period);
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

/** A day to leave, how long the flight takes, and the push for it. */
interface Try {
  leaves: number;
  days: number;
  needs: number;
}

/** Looks for the flight in small steps, so that it can be spread over many frames. Null without data. */
export function* seekCoast(
  system: SolarSystem,
  id: NearId,
  today: number,
): Generator<undefined, Coast | null> {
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
  /** How much it has to speed up in a low orbit, km/s. Endless for a way that is not wanted. */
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
    return way ? fromLowOrbit(distance(way.start, home.velocity)) : Infinity;
  };
  const usual = halfWay(period);
  const [shortest, longest] = FLIGHTS.map((share) => share * usual);
  const last = today + lookAhead(period);
  /** The best flight that leaves on a day, looked for in steps. */
  const roughly = (leaves: number, from: number, to: number, steps: number): Try => {
    let best = { leaves, days: from, needs: Infinity };
    for (let k = 0; k <= steps; k++) {
      const days = from + ((to - from) * k) / steps;
      const needs = push(leaves, days);
      if (needs < best.needs) best = { leaves, days, needs };
    }
    return best;
  };
  /** The same to the minute, close to a flight that takes about as long. */
  const exactly = (leaves: number, about: number, spread: number): Try => {
    const within = (days: number): number => Math.min(longest, Math.max(shortest, days));
    const near = roughly(leaves, within(about - spread), within(about + spread), 8);
    const [from, to] = [-1, 1].map((side) => within(near.days + (side * spread) / 4));
    const days = lowest((take) => push(leaves, take), from, to);
    const needs = push(leaves, days);
    return needs < near.needs ? { leaves, days, needs } : near;
  };

  // All days first.
  const step = (last - today) / GRID[0];
  const longer = (longest - shortest) / GRID[1];
  const all: Try[] = [];
  for (let i = 0; i <= GRID[0]; i++) {
    all.push(roughly(today + i * step, shortest, longest, GRID[1]));
    yield;
  }
  // Then closer and closer around each low point.
  const lows: Try[] = [];
  for (const [i, rough] of all.entries()) {
    const [before, after] = [all[i - 1]?.needs ?? Infinity, all[i + 1]?.needs ?? -Infinity];
    if (rough.needs === Infinity || rough.needs > before || rough.needs > after) continue;
    let low = rough;
    for (let gap = step / 6, spread = 4 * longer; gap > 1e-4; gap /= 3, spread /= 2) {
      const { leaves, days } = low;
      const steps = low === rough ? 9 : 3;
      for (let k = -steps; k <= steps; k++) {
        const day = leaves + k * gap;
        if (day < today || day > last) continue;
        const found = exactly(day, days, Math.max(spread, longer / 2));
        if (found.needs < low.needs) low = found;
      }
      yield;
    }
    // Where only the longest flight is good enough, an even longer one would be better.
    if (low.days > 0.99 * longest) continue;
    const previous = lows.at(-1);
    if (previous && low.leaves - previous.leaves < WINDOW) {
      if (low.needs < previous.needs) lows[lows.length - 1] = low;
    } else lows.push(low);
  }
  const least = Math.min(...lows.map(({ needs }) => needs));
  const chosen = lows.find(({ leaves, needs }) => {
    // Today may only be the rest of a good time that has just passed.
    const more = leaves - today < 1e-3 ? AS_GOOD.today : AS_GOOD.later;
    return needs <= more * least;
  });
  if (missing || !chosen) return null;

  const { leaves, days } = chosen;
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

/** All of the search at once. Null without data. */
export function coastTo(system: SolarSystem, id: NearId, today: number): Coast | null {
  return atOnce(seekCoast(system, id, today));
}
export function atOnce<T>(steps: Generator<undefined, T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

const GM_EARTH = gmOf('earth');
/** A low orbit, where a spacecraft waits before it leaves: 200 km up. In km from the middle of the Earth. */
export const LOW_ORBIT = bodyById('earth')!.radius.equatorial + 200;

/** How fast it goes there, km/s. */
export const ORBIT_SPEED = Math.sqrt(GM_EARTH / LOW_ORBIT);

/** By how much it has to speed up from there to have a speed left once the Earth is far behind, km/s. */
const fromLowOrbit = (left: number): number =>
  Math.sqrt(left ** 2 + (2 * GM_EARTH) / LOW_ORBIT) - ORBIT_SPEED;
export const pushFromOrbit = ({ departure }: Coast): number => fromLowOrbit(length(departure));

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
