import { type BufferGeometry, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { EXTENT } from '@/app/tripView.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, DEG, J2000_JD, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { PROBE_ERROR_KM } from '@/core/ephemeris/provenance.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { cross, distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { craftAt, craftState, fromSun, groundOf, overGround, TRACKS } from '@/core/trip/craft.ts';
import { IN_LINE, LINE, longitudeOf, placeInLine, realLongitudes } from '@/core/trip/lineUp.ts';
import { MACHINE_IDS, type MachineId, machineById, machines } from '@/core/trip/machines.ts';
import { marblePace, marbles, modelText } from '@/core/trip/marble.ts';
import { paceAlong } from '@/core/trip/pace.ts';
import { buildRoad, PASSED, type Road } from '@/core/trip/road.ts';
import {
  BEATS,
  COAST,
  dateAt,
  dateAtStop,
  ESCAPE,
  FAR,
  inOrder,
  kmAt,
  lookAngle,
  openingDate,
  pace,
  passing,
  ROAD_KM,
  secondsFor,
  stageAt,
  stages,
  startOf,
  TRIP_SECONDS,
  TRIP_TDB,
} from '@/core/trip/story.ts';
import {
  earthsBetween,
  FAR_KM,
  farText,
  kmDone,
  kmText,
  remarkAt,
  tell,
  timeText,
} from '@/core/trip/telling.ts';
import { calendarToTdb, formatUtc } from '@/core/time/index.ts';
import { MODELS } from '@/scene/machines/index.ts';
import horizons from './fixtures/horizons-trip.json';
import { loadStore } from './loadStore.ts';

const TODAY = calendarToTdb(2026, 12, 23);
const MONTHS = [
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September'],
  ...['October', 'November', 'December'],
];
const machine = (id: MachineId) => machineById(id)!;

let store: EphemerisStore;
let system: SolarSystem;
let road: Road;
beforeAll(async () => {
  store = await loadStore();
  system = new SolarSystem(store);
  await store.loadPaths();
  const dates = machines.map((one) => openingDate(one, TODAY));
  for (const { jd } of horizons.samples) dates.push(jd - J2000_JD);
  for (const tdb of [...dates, TODAY, TRIP_TDB]) await store.loadPlanets(tdb);
  road = buildRoad(system, dateAtStop)!;
});

describe('the fastest spacecraft against JPL Horizons', () => {
  it.each(horizons.samples)('$id from the $center on JD $jd', ({ id, jd, center, ...real }) => {
    const tdb = jd - J2000_JD;
    const state = craftState(system, id as MachineId, tdb)!;
    if (center === 'earth') {
      const home = fromSun(system, 'earth', tdb)!;
      sub(state.position, state.position, home.position);
    }
    const error = distance(state.position, real.position as Vec3);
    // The hours after the launch are not in the data of the app, but in a table of their own. The known errors of
    // the others are from the middle of the solar system, and the place of the Sun adds up to 200 km.
    const known = PROBE_ERROR_KM[TRACKS[id as MachineId]!] + 200;
    expect(error).toBeLessThan(center === 'earth' ? 40 : known);
    if (real.velocity) {
      expect(distance(state.velocity, real.velocity as Vec3)).toBeLessThan(0.005);
    }
  });

  it('reach the speeds that were published', () => {
    const { tdb, speed } = machine('parker');
    let fastest = 0;
    for (let hours = -6; hours < 6; hours += 0.05) {
      fastest = Math.max(
        fastest,
        length(craftState(system, 'parker', tdb! + hours / 24)!.velocity),
      );
    }
    expect(Math.abs(fastest - speed)).toBeLessThan(0.1);
    const now = length(craftState(system, 'voyager', TODAY)!.velocity);
    expect(Math.abs(now - machine('voyager').speed)).toBeLessThan(0.02);
    expect(speed).toBeGreaterThan(ESCAPE.sun);
  });
});

/** Share of the surface with a normal that looks to the other side than the winding does. */
function insideOut({ attributes: { position, normal }, index }: BufferGeometry): number {
  let [all, wrong] = [0, 0];
  const [a, b, c, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const corners = [0, 1, 2].map((k) => index?.getX(i + k) ?? i + k);
    [a, b, c].forEach((corner, k) => corner.fromBufferAttribute(position, corners[k]));
    const face = b.sub(a).cross(c.sub(a));
    const sum = new Vector3();
    for (const corner of corners) sum.add(n.fromBufferAttribute(normal, corner));
    all += face.length();
    if (face.dot(sum) < 0) wrong += face.length();
  }
  return wrong / all;
}

describe('the vehicles', () => {
  it('are all there once, the fastest first', () => {
    expect(machines.map(({ id }) => id)).toEqual([...MACHINE_IDS]);
    expect(inOrder.map(({ id }) => id)).toEqual([...MACHINE_IDS]);
    expect(new Set(machines.map(({ name }) => name)).size).toBe(machines.length);
    for (const { sources, facts, speed } of machines) {
      expect(sources.length).toBeGreaterThan(0);
      expect(facts.length).toBeGreaterThan(1);
      expect(speed).toBeLessThan(SPEED_OF_LIGHT_KMS / 1000);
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
    const size = id === 'voyager' ? 20.1 : machine(id).size;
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

  it('start above the places of their records, upright and on the right day', () => {
    for (const one of machines) {
      const tdb = openingDate(one, TODAY);
      if (one.tdb !== null) {
        const day = new Date(`${formatUtc(tdb).slice(0, 10)}T00:00:00Z`);
        const [date, month, year] = [
          day.getUTCDate(),
          MONTHS[day.getUTCMonth()],
          day.getUTCFullYear(),
        ];
        if (/^\d+ [A-Z]/.test(one.when)) expect(one.when).toBe(`${date} ${month} ${year}`);
      }
      const { ahead, up, anchor, place, ground } = craftAt(system, one, tdb)!;
      expect(dot(ahead, up)).toBeCloseTo(0, 9);
      expect(length(up)).toBeCloseTo(1, 9);
      if (one.site) {
        expect(anchor).toBe('earth');
        expect(dot(place, ground!) / length(place) / length(ground!)).toBeCloseTo(1, 9);
      }
    }
  });

  it('went as far over the ground as it says', () => {
    const lengths = { x43: 1574, x15: 330, blackbird: 5571, concorde: 5571 };
    for (const [id, km] of Object.entries(lengths)) {
      const { from, to, text } = machine(id as MachineId).route!;
      expect(text).toContain(km.toLocaleString('en-US'));
      const ends = [from, to].map((site) => groundOf(site, TODAY));
      let way = 0;
      for (let i = 0; i < 100; i++) {
        const [a, b] = [i, i + 1].map((step) => overGround(ends[0], ends[1], step / 100));
        const turn = dot(a, b) / length(a) / length(b);
        way += Math.acos(Math.min(1, turn)) * bodyById('earth')!.radius.mean;
      }
      expect(Math.abs(way / km - 1)).toBeLessThan(0.04);
    }
  });
});

describe('all planets in one line', () => {
  it('keeps each on its real orbit', () => {
    const real = realLongitudes(system, TRIP_TDB)!;
    expect(real).toHaveLength(IN_LINE.length);
    for (const id of PASSED) {
      if (id === 'moon') continue;
      const { semiMajorAxisKm, eccentricity } = orbitOf(id);
      const place = placeInLine(system, id, TRIP_TDB)!;
      const away = length(place);
      expect(away).toBeGreaterThan(semiMajorAxisKm * (1 - eccentricity) * 0.99);
      expect(away).toBeLessThan(semiMajorAxisKm * (1 + eccentricity) * 1.01);
      // Seen from the Sun, all stand in one direction, apart from the tilt of their orbits.
      const turn = Math.atan2(cross([0, 0, 0], LINE, place)[2], dot(LINE, place));
      expect(Math.abs(turn)).toBeLessThan(0.02 * DEG);
      expect(Math.abs(place[2]) / away).toBeLessThan(Math.sin(2.6 * DEG));
    }
  });

  it('finds the real longitudes of the planets', () => {
    const real = realLongitudes(system, TODAY)!;
    const mars = fromSun(system, 'mars', TODAY)!.position;
    const turn = real[3] - Math.atan2(mars[1], mars[0]);
    expect(Math.abs(Math.sin(turn))).toBeLessThan(0.01 * DEG);
    expect(longitudeOf([1, 0, 0])).toBeCloseTo(0, 12);
  });
});

/** Widest and closest distance of the planets, NASA fact sheets. */
function orbitOf(id: string): { semiMajorAxisKm: number; eccentricity: number } {
  const orbits: Record<string, [number, number]> = {
    mars: [227.956, 0.0935],
    jupiter: [778.479, 0.0487],
    saturn: [1432.041, 0.052],
    uranus: [2867.043, 0.0469],
    neptune: [4514.953, 0.0097],
  };
  const [million, eccentricity] = orbits[id];
  return { semiMajorAxisKm: million * 1e6, eccentricity };
}

describe('the road', () => {
  it('has the distances that the film counts with', () => {
    for (const { id, km } of road.stops) {
      if (id === 'earth') continue;
      expect(Math.abs(km - ROAD_KM[id])).toBeLessThan(id === 'edge' ? 1e5 : 5);
    }
    expect(ROAD_KM.edge / AU_KM).toBeGreaterThan(110);
    expect(ROAD_KM.edge / AU_KM).toBeLessThan(125);
  });

  it('is smooth, and as long as it says', () => {
    let way = 0;
    let before = road.at(0);
    for (let i = 1; i <= 4000; i++) {
      const place = road.at((road.length * i) / 4000);
      way += distance(place, before);
      before = place;
    }
    expect(Math.abs(way / road.length - 1)).toBeLessThan(1e-3);
    for (const { km, place } of road.stops) {
      expect(distance(road.at(km), place)).toBeLessThan(1);
      const [a, b] = [km - 1, km + 1].map((at) => road.ahead(Math.max(0, at)));
      expect(dot(a, b)).toBeGreaterThan(1 - 1e-9);
      expect(dot(road.ahead(km), LINE)).toBeGreaterThan(0.99);
    }
  });

  it('never runs into a planet', () => {
    for (const { id, near } of road.stops) {
      if (id === 'edge') continue;
      expect(near).toBeGreaterThan(1.3 * bodyById(id)!.radius.mean);
    }
  });
});

describe('the pace of the film', () => {
  it('goes both ways, and only forward', () => {
    let before = -1;
    for (let seconds = 0; seconds <= pace.seconds; seconds += 0.05) {
      const km = pace.kmAt(seconds);
      expect(km).toBeGreaterThan(before);
      before = km;
      if (km > 0) expect(pace.secondsAt(km)).toBeCloseTo(seconds, 5);
    }
  });

  it('is slow at each stop and quick in between', () => {
    const stops = [0, 1e6, 1e8].map((at) => ({ at, near: 5000, seconds: 1.5 }));
    const { speedAt } = paceAlong(stops, 1e9, { first: 3, then: 3 });
    expect(speedAt(1e6)).toBeLessThan(6000);
    expect(speedAt(5e7)).toBeGreaterThan(1e6);
  });

  it('tells about each planet while it is next to it', () => {
    for (const id of PASSED) {
      expect(stageAt(passing(id)).id).toBe(id);
      expect(kmAt(passing(id))).toBeCloseTo(ROAD_KM[id], 0);
      // To the left of the road, where the planet is.
      expect(lookAngle(passing(id))).toBeGreaterThan(50);
      expect(lookAngle(passing(id))).toBeLessThan(110);
    }
    expect(stages.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(TRIP_SECONDS, 6);
    expect(startOf('record')).toBe(0);
  });
});

describe('what the trip says', () => {
  const texts = machines.flatMap((one) => [
    ...stages.map(({ id }) => tell(one, id)),
    ...[one.record, one.reach, one.truly, one.title, ...one.facts.flat()],
  ]);

  it('is short, and has no number that is none', () => {
    for (const text of texts) {
      expect(text.length, text).toBeLessThanOrEqual(260);
      expect(text).not.toMatch(/—|NaN|undefined|Infinity|Info panel/);
    }
    for (const one of machines) {
      for (let seconds = 0; seconds <= TRIP_SECONDS; seconds += 0.5) {
        const remark = remarkAt(one, seconds);
        if (remark) expect(remark).not.toMatch(/—|NaN|undefined|Infinity/);
        if (seconds > BEATS.go + 2 && seconds < COAST.from) expect(remark).not.toBeNull();
      }
    }
  });

  it('puts the names into sentences, and explains only what is so', () => {
    expect(tell(machine('station'), 'start')).toMatch(/^The International Space Station is 109 m/);
    expect(tell(machine('maglev'), 'pair')).toContain('At its top speed, the L0 maglev train');
    expect(tell(machine('voyager'), 'pair')).toContain('At its speed of today, Voyager 1');
    expect(tell(machine('parker'), 'moon')).toContain('because the Earth held it back');
    expect(tell(machine('car'), 'moon')).not.toContain('because');
    expect(ESCAPE.earth).toBeCloseTo(11.19, 2);
    expect(ESCAPE.sun).toBeCloseTo(42.12, 2);
  });

  it('counts the way and the time from the distances', () => {
    expect(timeText(secondsFor(machine('parker'), ROAD_KM.moon))).toBe('35 min 33 s');
    // At 27,600 km/h: 407,067 / 27,600 hours.
    expect(secondsFor(machine('station'), ROAD_KM.moon) / 3600).toBeCloseTo(14.75, 1);
    expect(kmText(0.146)).toBe('146 m');
    expect(farText(FAR_KM.star)).toBe('40.2 trillion km');
    expect(FAR_KM.star / 9.4607e12).toBeCloseTo(4.246, 2);
    expect(earthsBetween(384_400)).toBe(29);
    expect(tell(machine('concorde'), 'all')).toContain('45.3 billion light-years');
  });

  it('only ever gets further away', () => {
    let before = 0;
    for (let seconds = BEATS.go; seconds <= TRIP_SECONDS; seconds += 0.02) {
      const km = kmDone(seconds);
      expect(km).toBeGreaterThanOrEqual(before);
      before = km;
    }
    expect(before).toBeGreaterThan(0.999 * FAR_KM.all);
    expect(FAR.map((id) => stageAt(startOf(id) + 0.01).id)).toEqual([...FAR]);
  });

  it('shrinks the Earth to a marble', () => {
    const { mean } = bodyById('earth')!.radius;
    expect(modelText(2 * mean)).toBe('1 cm');
    expect(marbles.find(([name]) => name === 'The Moon')![1]).toBe('2.7 mm wide, 32 cm away');
    expect(marbles.find(([name]) => name === 'The Sun')![1]).toBe('1.09 m wide, 117 m away');
    // 687,000 km in an hour are 54 Earths next to each other.
    expect(marblePace(machine('parker'))).toBe('54 cm an hour');
  });

  it('keeps the calendar steady before the trip', () => {
    for (const one of machines) {
      let before = dateAt(one, 0, TODAY);
      for (let seconds = 0.05; seconds < BEATS.line.from; seconds += 0.05) {
        const tdb = dateAt(one, seconds, TODAY);
        expect(tdb).toBeGreaterThanOrEqual(before);
        before = tdb;
      }
    }
  });
});
