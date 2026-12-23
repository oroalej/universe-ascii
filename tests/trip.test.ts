import { type BufferGeometry, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { EXTENT } from '@/app/tripView.ts';
import { bodyById, gmOf } from '@/core/bodies/index.ts';
import { AU_KM, DEG, GM_SUN, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { turnBetween } from '@/core/math/turn.ts';
import { distance, dot, length, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
import { fallBetween } from '@/core/physics/lambert.ts';
import { osculatingOrbit } from '@/core/physics/orbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { calendarToTdb, formatUtc, utcMsToTdb } from '@/core/time/index.ts';
import { aroundSun, coastTo, placeAfter } from '@/core/trip/coast.ts';
import { FAMOUS, FLOWN_SOURCES, realFlights } from '@/core/trip/flown.ts';
import { GOAL_IDS, goalById, type GoalId, goals, isFar, type NearId } from '@/core/trip/goals.ts';
import { MACHINE_IDS, machineById, machines } from '@/core/trip/machines.ts';
import { marblePace, marblesTo, modelText } from '@/core/trip/marble.ts';
import { paceAlong } from '@/core/trip/pace.ts';
import {
  ESCAPE,
  type Film,
  filmOf,
  GO,
  inOrder,
  secondsFor,
  secondsTo,
  stageAt,
} from '@/core/trip/story.ts';
import {
  couldGo,
  earthsBetween,
  kmOf,
  remarkAt,
  tell,
  timeCompared,
  TRIP_SOURCES,
} from '@/core/trip/telling.ts';
import { farText, kmText, timeText } from '@/core/trip/units.ts';
import { ABOVE_EARTH, fromSun, nextMeeting, type Way, wayTo } from '@/core/trip/way.ts';
import { MODELS } from '@/scene/machines/index.ts';
import published from './fixtures/trip-flights.json';
import { loadStore } from './loadStore.ts';

const TODAY = calendarToTdb(2026, 12, 23, 12);
const coasting = goals.filter(({ coasts }) => coasts).map(({ id }) => id);

let store: EphemerisStore;
let system: SolarSystem;
const known = new Map<string, Way>();
const way = (id: GoalId, coasts: boolean): Way => known.get(`${id} ${coasts}`)!;
const all = (): Way[] => [...known.values()];
beforeAll(async () => {
  store = await loadStore();
  // One date in each of the files, which hold 25 years.
  for (let years = 0; years <= 40; years += 20) await store.loadPlanets(TODAY + years * 365.25);
  system = new SolarSystem(store);
  for (const id of GOAL_IDS) known.set(`${id} false`, wayTo(system, id, false, TODAY)!);
  for (const id of coasting) known.set(`${id} true`, wayTo(system, id, true, TODAY)!);
});

describe('falling from one place to another', () => {
  const EARTH = 398600.4418;
  // The worked examples of Curtis, “Orbital Mechanics for Engineering Students”, 5.2, and of Vallado,
  // “Fundamentals of Astrodynamics and Applications”, 7-5.
  it.each([
    {
      ...{ from: [5000, 10000, 2100], to: [-14600, 2500, 7000], seconds: 3600 },
      ...{ start: [-5.9925, 1.9254, 3.2456], end: [-3.3125, -4.1966, -0.38529] },
    },
    {
      ...{ from: [15945.34, 0, 0], to: [12214.83899, 10249.46731, 0], seconds: 76 * 60 },
      ...{ start: [2.058913, 2.915965, 0], end: [-3.451565, 0.910315, 0] },
    },
  ])('takes the speeds of the textbooks', ({ from, to, seconds, start, end }) => {
    const found = fallBetween(from as Vec3, to as Vec3, seconds, [0, 0, 1], EARTH)!;
    expect(distance(found.start, start as Vec3)).toBeLessThan(2e-4);
    expect(distance(found.end, end as Vec3)).toBeLessThan(2e-4);
  });

  it('leads there along its ellipse', () => {
    const [from, to]: Vec3[] = [
      [AU_KM, 0, 0],
      [-1.4 * AU_KM, 0.5 * AU_KM, 0.03 * AU_KM],
    ];
    const seconds = 240 * SECONDS_PER_DAY;
    const { start } = fallBetween(from, to, seconds, [0, 0, 1], GM_SUN)!;
    const orbit = osculatingOrbit({ position: from, velocity: start }, GM_SUN)!;
    expect(distance(placeAfter(orbit, 0), from)).toBeLessThan(1);
    expect(distance(placeAfter(orbit, seconds), to)).toBeLessThan(100);
  });
});

const utc = (text: string): number => utcMsToTdb(Date.parse(text));

describe('the flights and dates that others have worked out', () => {
  beforeAll(async () => {
    for (const year of [1985, 1995]) await store.loadPlanets(calendarToTdb(year, 1, 1));
  });

  it.each(published.flights)('needs as much to $to on $leaves', (flight) => {
    const [leaves, arrives] = [utc(flight.leaves), utc(flight.arrives)];
    const [home, there] = [
      aroundSun(system, 'earth', leaves)!,
      aroundSun(system, flight.to, arrives)!,
    ];
    const [a, b] = [home.position, there.position];
    expect(a[0] * b[1] > a[1] * b[0]).toBe(flight.less);
    const way = fallBetween(a, b, (arrives - leaves) * SECONDS_PER_DAY, [0, 0, 1], GM_SUN)!;
    const c3 = distance(way.start, home.velocity) ** 2;
    // The handbooks only name the day.
    expect(Math.abs(c3 / flight.c3 - 1)).toBeLessThan(0.012);
    if (flight.arrival) {
      expect(Math.abs(distance(way.end, there.velocity) - flight.arrival)).toBeLessThan(0.05);
    }
  });

  it('finds the same best days for Mars', () => {
    for (const { to, less, leaves, arrives, c3 } of published.flights) {
      if (to !== 'mars' || !less || leaves < '2028') continue;
      const found = coastTo(system, 'mars', utc(leaves) - 400)!;
      expect(Math.abs(found.leaves - utc(leaves)), leaves).toBeLessThan(2);
      expect(Math.abs(found.arrives - utc(arrives)), arrives).toBeLessThan(3);
      expect(dot(found.departure, found.departure)).toBeCloseTo(c3, 1);
    }
  });

  it('meets the planets on the same days', () => {
    const away = (id: string, tdb: number): number =>
      distance(fromSun(system, id, tdb)!.position, fromSun(system, 'earth', tdb)!.position);
    for (const { id, utc: day, km, within } of published.meetings) {
      const met = nextMeeting(system, id as NearId, TODAY)!;
      expect(Math.abs(met - utc(day)) * 24, id).toBeLessThan(1);
      expect(Math.abs(away(id, met) - km), id).toBeLessThan(within);
    }
    for (const { id, utc: day, au } of published.oppositions) {
      expect(away(id, utc(day)) / AU_KM, id).toBeCloseTo(au, 3);
      expect(Math.abs(nextMeeting(system, id as NearId, TODAY)! - utc(day)), id).toBeLessThan(3);
    }
    const full = nextMeeting(system, 'moon', TODAY)!;
    expect(Math.abs(full - utc(published.fullMoon.utc)) * 24).toBeLessThan(0.5);
    expect(Math.abs(away('moon', full) - published.fullMoon.km)).toBeLessThan(30);
  });
});

describe('the flight of a spacecraft to a planet', () => {
  it.each(coasting.filter((id) => id !== 'moon'))('takes the least push to %s', (id) => {
    const flight = coastTo(system, id as NearId, TODAY)!;
    const needs = (leaves: number, arrives: number): number => {
      const [home, there] = [aroundSun(system, 'earth', leaves)!, aroundSun(system, id, arrives)!];
      const [a, b] = [home.position, there.position];
      // Up to 175 degrees around the Sun, counted in the plane of the orbit of the Earth.
      const turn = (a[0] * b[1] - a[1] * b[0]) / Math.hypot(a[0], a[1]) / Math.hypot(b[0], b[1]);
      if (turn < Math.sin(5 * DEG)) return Infinity;
      const path = fallBetween(a, b, (arrives - leaves) * SECONDS_PER_DAY, [0, 0, 1], GM_SUN);
      return path ? distance(path.start, home.velocity) : Infinity;
    };
    const { leaves, arrives } = flight;
    const best = length(flight.departure);
    expect(needs(leaves, arrives)).toBeCloseTo(best, 6);
    // On the days around both dates, and on all others, it takes more.
    for (const step of [0.5, 3, 20]) {
      for (const [a, b] of [...[-1, 0, 1].flatMap((i) => [-3, -1, 1, 3].map((k) => [i, k]))]) {
        const [day, other] = [leaves + a * step, arrives + b * step];
        if (day >= TODAY) expect(needs(day, other)).toBeGreaterThan(best - 1e-5);
      }
    }
    for (let days = 0; days < 395; days += 5) {
      expect(needs(TODAY + days, TODAY + days + arrives - leaves)).toBeGreaterThan(best - 1e-5);
    }
    const [from, to] = [aroundSun(system, 'earth', leaves)!, aroundSun(system, id, arrives)!];
    expect(distance(from.position, placeAfter(flight.orbit, 0))).toBeLessThan(1);
    const seconds = (arrives - leaves) * SECONDS_PER_DAY;
    expect(distance(to.position, placeAfter(flight.orbit, seconds))).toBeLessThan(1000);
  });

  it('leaves on the same good day, whenever it is asked before that', () => {
    const leaves = (id: NearId, today: string): string =>
      formatUtc(coastTo(system, id, utc(today))!.leaves).slice(0, 10);
    // Two low points of the push lie within three weeks here, and the second one is lower.
    for (const today of ['2029-11-02', '2029-11-07', '2029-11-13', '2030-09-18']) {
      expect(leaves('venus', today), today).toBe('2031-06-11');
    }
    // The next year is as good, but not better.
    for (const today of ['2026-12-23', '2027-04-17', '2027-04-20', '2027-05-20']) {
      expect(leaves('neptune', today), today).toBe('2027-05-22');
    }
    expect(leaves('mars', '2028-12-02')).toBe('2028-12-09');
    // Just after that it still leaves, but not weeks later.
    expect(leaves('mars', '2028-12-11')).toBe('2028-12-11');
    expect(leaves('mars', '2029-01-05')).toBe('2031-01-28');
  });

  it('needs much more on most other days, as the card says', () => {
    for (const id of ['venus', 'mars', 'mercury', 'jupiter', 'neptune'] as const) {
      const { leaves, arrives, departure } = coastTo(system, id, TODAY)!;
      let more = 0;
      for (let i = 0; i < 50; i++) {
        let least = Infinity;
        const day = TODAY + 8 * i;
        const [home, days] = [aroundSun(system, 'earth', day)!, arrives - leaves];
        for (let k = 0; k <= 30; k++) {
          const flies = days * (0.6 + (k / 30) * 0.9);
          const { position } = aroundSun(system, id, day + flies)!;
          const [a, b] = [home.position, position];
          const turn =
            (a[0] * b[1] - a[1] * b[0]) / Math.hypot(a[0], a[1]) / Math.hypot(b[0], b[1]);
          if (turn < Math.sin(5 * DEG)) continue;
          const path = fallBetween(a, b, flies * SECONDS_PER_DAY, [0, 0, 1], GM_SUN);
          if (path) least = Math.min(least, distance(path.start, home.velocity));
        }
        if (least > 1.5 * length(departure)) more++;
      }
      expect(more / 50, id).toBeGreaterThan(0.6);
    }
  });

  it('never leaves for the Moon before today', () => {
    // The Moon is full close to where it is farthest away, and the way there takes longest.
    for (const today of ['2027-08-12T00:00Z', '2039-12-25T06:00Z']) {
      const { leaves } = wayTo(system, 'moon', true, utc(today))!;
      expect(leaves, today).toBeGreaterThan(utc(today));
    }
  });

  it('climbs to the Moon in as long as half an ellipse takes', () => {
    const { coast, km } = way('moon', true);
    const days = coast!.arrives - coast!.leaves;
    // Kepler's third law, for an ellipse from the start to the place beside the Moon.
    const top = length(sub([0, 0, 0], way('moon', true).fromEarth(km), [0, 0, 0]));
    const half = Math.PI * Math.sqrt(((ABOVE_EARTH + top) / 2) ** 3 / gmOf('earth'));
    expect(days).toBeCloseTo(half / SECONDS_PER_DAY, 6);
    // Apollo sped up by 3.05 to 3.25 km/s from a low orbit.
    expect(coast!.push).toBeGreaterThan(3);
    expect(coast!.push).toBeLessThan(3.3);
  });
});

describe('the closest meetings', () => {
  it('of a planet and the Earth are the shortest of all days', () => {
    for (const id of ['venus', 'mars', 'jupiter', 'neptune', 'pluto'] as const) {
      const met = nextMeeting(system, id, TODAY)!;
      const far = (tdb: number): number =>
        distance(fromSun(system, id, tdb)!.position, fromSun(system, 'earth', tdb)!.position);
      for (const days of [-30, -3, 3, 30]) expect(far(met + days)).toBeGreaterThan(far(met));
    }
  });

  it('are found until the last hours', () => {
    for (const id of ['sun', 'mars', 'jupiter', 'moon'] as const) {
      const met = nextMeeting(system, id, TODAY)!;
      for (const hours of id === 'moon' ? [3, 1] : [36, 12, 1]) {
        expect(nextMeeting(system, id, met - hours / 24), `${id} ${hours}`).toBeCloseTo(met, 2);
      }
      expect(nextMeeting(system, id, met + 0.05)! - met, id).toBeGreaterThan(20);
    }
  });
});

describe('each way', () => {
  it('starts above the Earth and ends in front of the goal', () => {
    for (const { goal, coast, leaves, km, fromEarth, fromSun: at, end } of all()) {
      const name = `${goal.id} ${coast !== null}`;
      expect(length(fromEarth(0)), name).toBeCloseTo(ABOVE_EARTH, 6);
      const home = fromSun(system, 'earth', leaves)!.position;
      expect(distance(sub([0, 0, 0], at(0), home), fromEarth(0)), name).toBeLessThan(
        Math.max(1, 1e-9 * km),
      );
      expect(distance(at(km), end), name).toBeLessThan(Math.max(1, 1e-9 * km));
      if (isFar(goal.id)) continue;
      const there = fromSun(system, goal.id, coast?.arrives ?? leaves)!.position;
      const near = distance(end, there) / bodyById(goal.id)!.radius.mean;
      expect(near, name).toBeGreaterThan(3);
      expect(near, name).toBeLessThan(6);
    }
  });

  it('never leads through the Earth or the goal', () => {
    for (const { goal, coast, leaves, km, daysAt, fromEarth, fromSun: at, last } of all()) {
      const name = `${goal.id} ${coast !== null}`;
      for (let i = 0; i <= 400; i++) {
        const near = Math.min(km, 1e5) * (i / 400);
        expect(length(fromEarth(near)), name).toBeGreaterThan(8500);
      }
      if (last === null) continue;
      const wide = bodyById(goal.id)!.radius.mean;
      for (let i = 0; i <= 200; i++) {
        const near = km - Math.min(km / 2, 20 * last) * (1 - i / 200);
        const body = fromSun(system, goal.id, leaves + daysAt(near))!.position;
        expect(distance(at(near), body) / wide, name).toBeGreaterThan(2.5);
      }
    }
  });

  it('is smooth, and leads forward in place and time', () => {
    for (const { goal, coast, km, daysAt, flownAt, fromSun: at, stance } of all()) {
      const name = `${goal.id} ${coast !== null}`;
      const steps = 1500;
      let [days, flown] = [-1, -1];
      let place = at(0);
      let before: Vec3 | null = null;
      for (let i = 1; i <= steps; i++) {
        const now = at((km * i) / steps);
        const step = sub([0, 0, 0], now, place);
        // Next to the Earth it slows down a lot within one step.
        if (before && i > 8) {
          expect(distance(step, before) / length(before), name).toBeLessThan(0.05);
        }
        [before, place] = [step, now];
        if (!coast) continue;
        const [d, f] = [daysAt((km * i) / steps), flownAt((km * i) / steps)];
        expect(d, name).toBeGreaterThan(days);
        expect(f, name).toBeGreaterThan(flown);
        [days, flown] = [d, f];
      }
      for (const share of [0, 0.2, 0.45, 0.5, 0.55, 0.8, 1]) {
        const { ahead, up } = stance(share * km);
        expect(length(ahead), name).toBeCloseTo(1, 9);
        expect(length(up), name).toBeCloseTo(1, 9);
        expect(dot(ahead, up), name).toBeCloseTo(0, 9);
      }
      if (coast) expect(daysAt(km), name).toBeCloseTo(coast.arrives - coast.leaves, 3);
    }
  });

  it('is as long as the goal is far away', () => {
    const straight = (id: GoalId): number => way(id, false).km;
    for (const id of ['venus', 'mars', 'jupiter', 'neptune'] as const) {
      const { leaves, km } = way(id, false);
      const real = distance(
        fromSun(system, id, leaves)!.position,
        fromSun(system, 'earth', leaves)!.position,
      );
      expect(Math.abs(km / real - 1)).toBeLessThan(0.003);
    }
    expect(straight('edge') / AU_KM).toBeGreaterThan(110);
    expect(straight('edge') / AU_KM).toBeLessThan(125);
    expect(straight('star') / LIGHT_YEAR_KM).toBeCloseTo(4.246, 2);
    expect(straight('galaxy') / LIGHT_YEAR_KM / 1000).toBeCloseTo(27, 0);
    expect(straight('all') / LIGHT_YEAR_KM / 1e9).toBeCloseTo(45.3, 1);
  });

  it('turns from one stance to another at an even pace', () => {
    const a = { ahead: [1, 0, 0] as Vec3, up: [0, 0, 1] as Vec3 };
    const b = { ahead: [0, 1, 0] as Vec3, up: [0, 0, 1] as Vec3 };
    const half = turnBetween(a, b, 0.5);
    const middle = normalize([0, 0, 0], [1, 1, 0]);
    expect(distance(half.ahead, middle)).toBeLessThan(1e-9);
    expect(distance(half.up, [0, 0, 1])).toBeLessThan(1e-9);
  });
});

/** Share of the surface with a normal that looks to the other side than the winding does. */
function insideOut({ attributes: { position, normal }, index }: BufferGeometry): number {
  let [every, wrong] = [0, 0];
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const corners = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k);
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, corners[k]));
    const face = b.sub(a).cross(c.sub(a));
    const sum = new Vector3();
    for (const corner of corners) sum.add(n.fromBufferAttribute(normal, corner));
    every += face.length();
    if (face.dot(sum) < 0) wrong += face.length();
  }
  return wrong / every;
}

describe('the vehicles', () => {
  it('are all there once, and in order', () => {
    expect(machines.map(({ id }) => id)).toEqual([...MACHINE_IDS]);
    expect(inOrder.map(({ speed }) => speed)).toEqual(
      machines.map(({ speed }) => speed).sort((a, b) => b - a),
    );
    expect(new Set(machines.map(({ name }) => name)).size).toBe(machines.length);
    for (const { sources, facts, speed } of machines) {
      expect(sources.length).toBeGreaterThan(0);
      expect(facts.length).toBeGreaterThan(1);
      expect(speed).toBeLessThan(SPEED_OF_LIGHT_KMS / 1000);
    }
    // What has its engines in space can coast.
    const spacecraft = machines.filter(({ coasts }) => coasts).map(({ id }) => id);
    expect(spacecraft).toContain('starship');
    for (const id of ['x43', 'x15', 'concorde', 'car'] as const) {
      expect(spacecraft).not.toContain(id);
    }
  });

  it.each([...MACHINE_IDS])('%s is as large as it was published, and drawn upright', (id) => {
    const { hull, panels, glow } = MODELS[id]();
    const [low, high]: [Vec3, Vec3] = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ];
    for (const shape of [hull, panels, glow]) {
      if (!shape) continue;
      const { position, normal } = shape.attributes;
      for (const value of position.array) expect(Number.isFinite(value)).toBe(true);
      if (shape !== glow) expect(normal.count).toBe(position.count);
      if (shape === glow) continue;
      for (let i = 0; i < position.count; i++) {
        const at = [position.getX(i), position.getY(i), position.getZ(i)];
        for (const axis of [0, 1, 2]) {
          low[axis] = Math.min(low[axis], at[axis]);
          high[axis] = Math.max(high[axis], at[axis]);
        }
      }
    }
    expect(insideOut(hull), 'share of the hull that is inside out').toBeLessThan(0.01);
    // Voyager has antennas that its published length leaves out.
    const size = id === 'voyager' ? 20.1 : machineById(id).size;
    const longest = Math.max(...high.map((value, axis) => value - low[axis]));
    expect(Math.abs(longest / size - 1)).toBeLessThan(0.08);
    // New Horizons flies with its dish back.
    const [front, side, down] =
      id === 'new-horizons'
        ? [-low[2], Math.max(-low[1], high[1]), -low[0]]
        : [high[0], Math.max(-low[1], high[1]), -low[2]];
    const wanted = EXTENT[id];
    expect(front).toBeCloseTo(wanted.front, 1);
    expect(side).toBeCloseTo(wanted.side, 1);
    expect(down).toBeCloseTo(wanted.down, 1);
  });
});

describe('the pace of the film', () => {
  it('goes both ways, and only forward', () => {
    const stops = [0, 1e6, 1e8].map((at) => ({ at, near: 5000, seconds: 1.5 }));
    const pace = paceAlong(stops, 1e9, 9);
    let before = -1;
    for (let seconds = 0; seconds <= pace.seconds; seconds += 0.05) {
      const km = pace.kmAt(seconds);
      expect(km).toBeGreaterThan(before);
      before = km;
      if (km > 0) expect(pace.secondsAt(km)).toBeCloseTo(seconds, 4);
    }
  });

  it('gets there without a jump, in all films', () => {
    for (const one of all()) {
      const { km, goal, coast } = one;
      const name = `${goal.id} ${coast !== null}`;
      const film = filmOf(one);
      expect(film.kmAt(GO), name).toBeCloseTo(0, 6);
      expect(film.kmAt(film.there), name).toBeCloseTo(km, -Math.floor(Math.log10(km) - 8));
      expect(film.seconds, name).toBeLessThan(75);
      let before = 0;
      let date = film.dateAt(0);
      for (let seconds = 0; seconds <= film.seconds; seconds += 0.05) {
        const now = film.kmAt(seconds);
        expect(now, name).toBeGreaterThanOrEqual(before);
        before = now;
        const tdb = film.dateAt(seconds);
        expect(tdb, name).toBeGreaterThanOrEqual(date);
        date = tdb;
      }
      const { stages, stageStarts, out, back } = film;
      expect(stages.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(film.seconds, 6);
      expect([...stageStarts]).toEqual([...stageStarts].sort((a, b) => a - b));
      expect(stageAt(film, 0).id).toBe('ready');
      expect(stageAt(film, film.there).id).toBe('there');
      expect(out.arrive).toBeLessThan(back?.leave ?? film.there);
    }
  });

  it('shows the dates of a flight on the calendar', () => {
    const film = filmOf(way('mars', true));
    const { leaves, arrives } = way('mars', true).coast!;
    expect(film.dateAt(GO)).toBeCloseTo(leaves, 6);
    expect(film.dateAt(film.seconds)).toBeCloseTo(arrives, 3);
    // Next to the Earth a straight way starts on the day of its card.
    const straight = filmOf(way('mars', false));
    expect(straight.dateAt(straight.seconds)).toBe(way('mars', false).leaves);
  });
});

describe('what the trip says', () => {
  const each = function* (): Generator<[(typeof machines)[number], Film]> {
    for (const machine of machines) {
      for (const goal of goals) {
        for (const coasts of [false, true]) {
          if (coasts && !(machine.coasts && goal.coasts)) continue;
          yield [machine, filmOf(way(goal.id, coasts))];
        }
      }
    }
  };

  it('is short, and has no number that is none', () => {
    const wrong = /—|NaN|undefined|Infinity|Info panel|TODO/;
    const texts = [
      ...machines.flatMap((one) => [one.record, one.reach, one.title]),
      ...machines.flatMap((one) => goals.map((goal) => couldGo(one, goal))),
      ...machines.flatMap(({ facts }) => facts.flat()),
      ...machines.flatMap(({ sources }) => sources),
      ...Object.values(realFlights).flatMap((list) =>
        list.flatMap(({ name, time, detail }) => [name, time, detail]),
      ),
      ...[...FLOWN_SOURCES, ...TRIP_SOURCES],
    ];
    for (const [machine, film] of each()) {
      texts.push(...film.stages.map(({ id }) => tell(machine, film, id)));
      const silent: number[] = [];
      for (let seconds = 0; seconds <= film.seconds; seconds += 0.5) {
        const remark = remarkAt(machine, film, seconds);
        if (remark) {
          expect(remark).not.toMatch(wrong);
          expect(remark.length, remark).toBeLessThan(110);
        } else if (seconds > GO + 2) silent.push(seconds);
      }
      expect(silent, `${machine.id} ${film.way.goal.id} ${film.way.coast !== null}`).toEqual([]);
    }
    for (const text of new Set(texts)) {
      expect(text.length, text).toBeLessThanOrEqual(260);
      expect(text, text).not.toMatch(wrong);
    }
  });

  it('counts the time from the way and the speed', () => {
    const parker = machineById('parker');
    const moon = way('moon', false);
    expect(secondsTo(parker, moon)).toBeCloseTo(moon.km / parker.speed, 6);
    expect(secondsFor(parker, moon, 1000)).toBeCloseTo(1000 / parker.speed, 9);
    const mars = way('mars', true);
    const days = mars.coast!.arrives - mars.coast!.leaves;
    // On a coasting flight its top speed does not matter.
    expect(secondsTo(machineById('starship'), mars) / SECONDS_PER_DAY).toBeCloseTo(days, 9);
    expect(timeText(35 * 60 + 32)).toBe('35 min 32 s');
    expect(timeText(SECONDS_PER_DAY)).toBe('1 day');
    expect(timeText(16.55 * 365.25 * SECONDS_PER_DAY)).toBe('16.6 years');
    expect(kmText(0.146)).toBe('146 m');
    expect(farText(way('star', false).km)).toBe('40.2 trillion km');
    expect(earthsBetween(384_400)).toBe(29);
    expect(ESCAPE.earth).toBeCloseTo(11.19, 2);
    expect(ESCAPE.sun).toBeCloseTo(42.12, 2);
    expect(timeCompared(3600)).toBeNull();
    expect(timeCompared(400 * 365.25 * SECONDS_PER_DAY)).toEqual(['Lives of 80 years', '5']);
  });

  it('says whether a vehicle could go to this place', () => {
    const could = (machine: (typeof MACHINE_IDS)[number], id: GoalId): string =>
      couldGo(machineById(machine), goalById(id));
    expect(could('apollo', 'moon')).toBe(
      'It did. It left in 1969 and took 3.2 days. But it did not fly straight ahead, and it was not always this fast.',
    );
    expect(could('apollo', 'mars')).toMatch(/^No\./);
    for (const id of ['sun', 'venus'] as const) expect(could('parker', id)).toMatch(/^It did\./);
    for (const id of ['jupiter', 'saturn', 'edge'] as const) {
      expect(could('voyager', id)).toMatch(/^It did\./);
    }
    expect(could('new-horizons', 'edge')).toMatch(/^It is on its way\./);
    for (const id of ['moon', 'mars'] as const) expect(could('starship', id)).toMatch(/^Not yet\./);
    for (const { id } of machines) {
      for (const far of ['star', 'galaxy', 'all'] as const) expect(could(id, far)).toMatch(/^No\./);
    }
  });

  it('names the days that the way was worked out for', () => {
    const film = filmOf(way('mars', true));
    const { leaves, arrives } = way('mars', true).coast!;
    const year = (tdb: number): string => formatUtc(tdb).slice(0, 4);
    const starship = machineById('starship');
    expect(tell(starship, film, 'ready')).toContain(year(leaves));
    expect(tell(starship, film, 'there')).toContain(year(arrives));
    expect(tell(machineById('station'), filmOf(way('moon', false)), 'ready')).toMatch(
      /^The International Space Station is 109 m/,
    );
    expect(tell(machineById('voyager'), filmOf(way('star', false)), 'ready')).toContain(
      'at its speed of today',
    );
  });

  it('shrinks the Earth to a marble', () => {
    expect(modelText(2 * bodyById('earth')!.radius.mean)).toBe('1 cm');
    const rows = marblesTo(way('sun', false));
    expect(rows.map(([name]) => name)).toEqual(['The Earth', 'The Moon', 'The Sun']);
    expect(rows[1][1]).toBe('2.7 mm wide, 30 cm away');
    expect(rows[2][1]).toBe('1.09 m wide, 114 m away');
    expect(marblesTo(way('mars', true))[2][1]).toContain(modelText(kmOf(way('mars', true))));
    // 687,000 km in an hour are 54 Earths next to each other.
    expect(marblePace(machineById('parker'))).toBe('54 cm an hour');
  });

  it('knows how long the real flights took', () => {
    const times = (id: GoalId) => realFlights[id]!.map(({ name, time }) => `${name}: ${time}`);
    expect(times('mars')).toEqual([
      ...['Mariner 7: 130 days', 'Mariner 9: 167 days'],
      'Perseverance: 203 days',
    ]);
    expect(times('neptune')).toEqual(['Voyager 2: 12 years']);
    expect(times('moon')[0]).toBe('Luna 1: 1.4 days');
    for (const [id, name] of Object.entries(FAMOUS)) {
      expect(realFlights[id as GoalId]!.map((one) => one.name)).toContain(name);
    }
  });
});
