import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { agesElsewhere } from '@/core/birthday/ages.ts';
import {
  citiesOf,
  type City,
  type CityFile,
  findCities,
  largestIn,
} from '@/core/birthday/cities.ts';
import { constellationAt } from '@/core/birthday/constellations.ts';
import constellations from '@/core/birthday/constellations.json';
import {
  circleOf,
  dailyDrift,
  driftSpeed,
  headingOf,
  LifePath,
  turningSpeed,
} from '@/core/birthday/journeys.ts';
import { birthdayStar } from '@/core/birthday/birthdayStar.ts';
import { eclipsesAround } from '@/core/birthday/eclipses.ts';
import { horizonAt } from '@/core/birthday/horizon.ts';
import { milestones } from '@/core/birthday/milestones.ts';
import { tellBirthday } from '@/core/birthday/story.ts';
import { moonShadow } from '@/core/physics/eclipse.ts';
import { birthdayIn, civilAt, utcOf, wholeYears } from '@/core/birthday/localTime.ts';
import { moonPhaseAt, phasesAround } from '@/core/birthday/moonPhase.ts';
import { angleBetween, seenFromEarth, skyAt } from '@/core/birthday/sky.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { direction, ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { distance, length, sub } from '@/core/math/vec3.ts';
import { calendarToTdb, formatUtc, jdToTdb, tdbToUtcMs, utcMsToTdb } from '@/core/time/index.ts';
import fixture from './fixtures/horizons-birthday.json';
import eclipses from './fixtures/solar-eclipses.json';
import { loadStore } from './loadStore.ts';

/** From a Julian date in UT to TDB days since J2000. */
const ofUt = (julianDate: number): number => utcMsToTdb((julianDate - 2_440_587.5) * 86_400_000);
const names = constellations.names as Record<string, string>;
const dates = fixture.julianDates;

let system: SolarSystem;
let cities: City[];
beforeAll(async () => {
  const store = await loadStore();
  await Promise.all([-40, -20, 0, 20, 40].map((years) => store.loadPlanets(years * 365)));
  await store.loadPlanets(calendarToTdb(1930, 1, 1));
  await Promise.all(dates.map((date) => store.loadPlanets(jdToTdb(date))));
  system = new SolarSystem(store);
  const file = new URL('../public/data/birthday/cities.json', import.meta.url);
  cities = citiesOf(JSON.parse(await readFile(file, 'utf8')) as CityFile);
});

describe('the sky on a birthday', () => {
  const rows = (['sun', 'moon', 'jupiter', 'saturn'] as const).flatMap((id) =>
    dates.map((date, i) => ({ id, date, row: fixture[id][i] })),
  );

  it('matches JPL Horizons', () => {
    for (const { id, date, row } of rows) {
      const [ra, dec] = row as number[];
      const au = row[row.length - 2] as number;
      const seen = seenFromEarth(system, id, ofUt(date))!;
      expect(angleBetween(seen, direction(ra, dec)), `${id} on ${date}`).toBeLessThan(0.001);
      expect(Math.abs(length(seen) / AU_KM / au - 1), `${id} on ${date}`).toBeLessThan(1e-6);
    }
  });

  it('puts everything in the constellation that JPL names', () => {
    for (const { id, date, row } of rows) {
      const found = skyAt(system, ofUt(date))!.find((one) => one.id === id)!;
      expect(found.constellation, `${id} on ${date}`).toBe(names[row[row.length - 1] as string]);
    }
  });

  it('knows the stars that carry the name of their constellation, and the poles', () => {
    // Regulus, Sirius, Polaris, Acrux and Rigil Kentaurus, from the star catalogue of the app.
    for (const [ra, dec, name] of [
      [152.09, 11.97, 'Leo'],
      [101.29, -16.72, 'Canis Major'],
      [37.95, 89.26, 'Ursa Minor'],
      [186.65, -63.1, 'Crux'],
      [219.9, -60.83, 'Centaurus'],
      [0, -90, 'Octans'],
    ] as const)
      expect(constellationAt(direction(ra, dec))).toBe(name);
  });

  it('knows which planets went backwards, and when they were up', () => {
    // Mars turned around on 17 January and 2 April 1980, with the Sun right behind us in between.
    const mars = skyAt(system, calendarToTdb(1980, 2, 25))!.find(({ id }) => id === 'mars')!;
    expect(mars.backwards).toBe(true);
    expect(mars.fromSun).toBeGreaterThan(170);
    expect(skyAt(system, calendarToTdb(1980, 2, 25))![0].backwards).toBe(false);
  });
});

describe('the sky above a city', () => {
  const { julianDates, rows } = fixture.heights;

  it('has the Moon and Jupiter as high as JPL Horizons says', async () => {
    for (const { id, lat, lon, elevation } of rows) {
      for (const [i, date] of julianDates.entries()) {
        await system.store.loadPlanets(jdToTdb(date));
        const sky = skyAt(system, ofUt(date))!;
        const { altitude } = horizonAt({ ...cities[0], lat, lon }, ofUt(date), sky);
        const off = altitude[id as 'moon' | 'jupiter'] - elevation[i];
        expect(Math.abs(off), `${id} on ${date}`).toBeLessThan(0.02);
      }
    }
  });

  it('always has the Little Bear in the north of the north, and the south pole in the south', () => {
    const at = (lat: number, lon: number) =>
      horizonAt({ ...cities[0], lat, lon }, 0, skyAt(system, 0)!);
    // Halfway up is the pole itself, 35 degrees from the equator.
    for (let lon = -180; lon < 180; lon += 45) {
      expect(at(35, lon).north).toBe('Ursa Minor');
      expect(at(-35, lon).south).toBe('Octans');
      expect(at(89.9, lon).overhead).toBe('Ursa Minor');
    }
  });
});

describe('eclipses around a birthday', () => {
  it('are those of NASA’s catalogue', async () => {
    const shadow = moonShadow(system);
    for (const [time, deltaT] of eclipses.catalog.slice(-6) as [string, number][]) {
      const tdb = jdToTdb(Date.parse(`${time}Z`) / 86_400_000 + 2_440_587.5);
      expect(deltaT).toBeGreaterThan(0);
      for (const days of [-300, 0, 300]) await system.store.loadPlanets(tdb + days);
      expect(eclipsesAround(shadow, tdb + 3)?.before?.greatest).toBeCloseTo(tdb, 3);
      expect(eclipsesAround(shadow, tdb - 3)?.after?.greatest).toBeCloseTo(tdb, 3);
    }
  });
});

describe('a star as old as somebody', () => {
  it('sent the light of today around the day of birth', () => {
    const year = DAYS_PER_JULIAN_YEAR;
    // Proxima has planets, and is closer than anything else.
    expect(birthdayStar(0, 4.25 * year)?.star.id).toBe('proxima-centauri');
    for (let age = 4; age < 40; age += 0.5) {
      const found = birthdayStar(0, age * year);
      if (found) expect(Math.abs(found.lightYears - age)).toBeLessThan(0.6);
    }
    expect(birthdayStar(0, 0.5 * year)).toBeNull();
  });
});

describe('firsts in space', () => {
  it('are in order, in the year of their name, and have a source', () => {
    const days = milestones.map(({ tdb }) => tdb);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    for (const { id, tdb, source } of milestones) {
      expect(source.length, id).toBeGreaterThan(10);
      expect(formatUtc(tdb).slice(0, 4)).toBe(id.slice(-4));
    }
  });

  it('has Voyager 1 a light-day away on the day it says', async () => {
    const { tdb } = milestones.find(({ id }) => id === 'light-day-2026')!;
    await system.store.loadPaths();
    await system.store.loadPlanets(tdb);
    const [voyager, earth] = ['voyager-1', 'earth'].map((id) => {
      const state = createState();
      expect(system.stateAt(id, tdb, state)).toBe(true);
      return [...state.position] as const;
    });
    const seconds = distance(voyager, earth) / SPEED_OF_LIGHT_KMS;
    expect(Math.abs(seconds / 86_400 - 1)).toBeLessThan(0.001);
  });
});

describe('the story of a birthday', () => {
  const lives = [0, 0.5, 3, 31, 105, 226];

  it('moves on from the first day to today, and never past it', () => {
    for (const years of lives) {
      const story = tellBirthday(100, 100 + years * DAYS_PER_JULIAN_YEAR);
      expect(story.seconds).toBeLessThan(150);
      for (let at = 0; at <= story.seconds; at += 0.05) {
        expect(story.dateAt(at)).toBeGreaterThanOrEqual(story.born);
        expect(story.dateAt(at)).toBeLessThanOrEqual(story.born + story.days);
      }
      for (const id of ['background', 'straight'] as const)
        expect(story.dateAt(story.startOf(id) + 1)).toBeCloseTo(story.born + story.days, 6);
    }
  });

  it('counts the years without a jolt', () => {
    const story = tellBirthday(0, 40 * DAYS_PER_JULIAN_YEAR);
    for (const id of ['orbit', 'galaxy'] as const) {
      const from = story.startOf(id);
      const { seconds } = story.stages.find((stage) => stage.id === id)!;
      const step = 0.02;
      let before = 0;
      for (let at = from + step; at < from + seconds; at += step) {
        const speed = (story.dateAt(at) - story.dateAt(at - step)) / step / DAYS_PER_JULIAN_YEAR;
        // Years per second.
        expect(Math.abs(speed - before)).toBeLessThan(1);
        before = speed;
      }
    }
  });
});

describe('the Moon on a birthday', () => {
  it('is lit as JPL Horizons says', () => {
    dates.forEach((date, i) => {
      const { lit } = moonPhaseAt(system, ofUt(date))!;
      expect(lit * 100, String(date)).toBeCloseTo(fixture.moon[i][2] as number, 1);
    });
  });

  it('has its phase named', () => {
    const phases = dates.map((date) => moonPhaseAt(system, ofUt(date))!.name);
    expect(phases).toEqual([
      ...['Waning crescent', 'Waxing crescent', 'Waxing gibbous'],
      // The new Moon came 13 and a half hours after midnight.
      ...['Waning crescent', 'Waning crescent', 'Waxing crescent'],
    ]);
  });

  it('reaches its phases on time', () => {
    // Fred Espenak, "Phases of the Moon: 1901 to 2000", astropixels.com.
    const phases = phasesAround(system, calendarToTdb(2000, 1, 17));
    expect(phases.map(({ name, tdb }) => [name, formatUtc(tdb + 0.5 / 1440).slice(0, 16)])).toEqual(
      [
        ['New Moon', '2000-01-06 18:14'],
        ['First quarter', '2000-01-14 13:34'],
        ['Full Moon', '2000-01-21 04:40'],
        ['Last quarter', '2000-01-28 07:57'],
      ],
    );
  });
});

describe('journeys', () => {
  const born = calendarToTdb(1990, 5, 12, 8, 30);
  const walk = (years: number, lat = 14.6): LifePath => {
    const path = new LifePath(system, born, born + years * DAYS_PER_JULIAN_YEAR, lat);
    while (!path.complete) expect(path.extend(500)).toBe(true);
    return path;
  };

  it('goes once around the Sun in a year', () => {
    const { orbit } = walk(1).coveredBy(born + 365.256);
    // Length of an ellipse, Ramanujan 1914. Mean distance and eccentricity: NASA Earth Fact Sheet.
    const [a, e] = [149.598e6, 0.0167];
    const h = ((1 - Math.sqrt(1 - e * e)) / (1 + Math.sqrt(1 - e * e))) ** 2;
    const b = a * Math.sqrt(1 - e * e);
    const around = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
    expect(orbit / around).toBeCloseTo(1, 3);
    expect(orbit).toBeGreaterThan(939e6);
    expect(orbit).toBeLessThan(941e6);
  });

  it('has the speeds that JPL Horizons gives', () => {
    const own = createState();
    const sun = createState();
    dates.forEach((date, i) => {
      const tdb = jdToTdb(date);
      system.stateAt('earth', tdb, own);
      system.stateAt('sun', tdb, sun);
      const speed = apply([0, 0, 0], ICRF_TO_ECLIPTIC, sub([0, 0, 0], own.velocity, sun.velocity));
      const [x, y, z] = fixture.earthVelocity[i];
      expect(distance(speed, [x, y, z]), String(date)).toBeLessThan(2e-4);
    });
  });

  it('turns with the ground', () => {
    // The equator is 40,075 km long, and the ground there moves at 465.1 m/s.
    expect(circleOf(0)).toBeCloseTo(40_075, -1);
    expect(turningSpeed(0) * 1000).toBeCloseTo(465.1, 1);
    // WGS 84: one degree of longitude at 60 degrees north is 55.80 km.
    expect(circleOf(60) / 360).toBeCloseTo(55.8, 1);
    expect(turningSpeed(90)).toBeLessThan(1e-6);
  });

  it('adds up the way through space', () => {
    const path = walk(30);
    const seconds = 30 * DAYS_PER_JULIAN_YEAR * 86_400;
    const all = path.coveredBy(born + 30 * DAYS_PER_JULIAN_YEAR);
    // The loops around the Sun make the way a little longer than that of the Sun itself.
    for (const id of ['galaxy', 'background'] as const) {
      const longer = all[id] / (driftSpeed(id) * seconds);
      expect(longer).toBeGreaterThan(1);
      expect(longer).toBeLessThan(1.01);
    }
    expect(driftSpeed('background')).toBeCloseTo(369.82, 6);
    expect(all.turning).toBeLessThan(all.orbit);
    expect(all.orbit).toBeLessThan(all.galaxy);
    expect(all.galaxy).toBeLessThan(all.background);
    expect(path.coveredBy(born - 5)).toEqual({ turning: 0, orbit: 0, galaxy: 0, background: 0 });
  });

  it('draws the line through the Earth', () => {
    const path = walk(5);
    const own = createState();
    for (const days of [0, 100.3, 900, 1825]) {
      system.stateAt('earth', born + days, own);
      const at = apply([0, 0, 0], ICRF_TO_ECLIPTIC, own.position);
      expect(distance(path.placeAt(born + days), at) / AU_KM).toBeLessThan(6e-4);
    }
  });

  it('heads where the measurements say', () => {
    expect(constellationAt(headingOf('galaxy'))).toBe('Cygnus');
    // Planck 2020: the middle of the warmer side of the sky is on the border of Crater and Leo.
    expect(['Crater', 'Leo']).toContain(constellationAt(headingOf('background')));
    expect(length(dailyDrift('galaxy')) / 86_400).toBeCloseTo(driftSpeed('galaxy'), 6);
  });
});

describe('ages on other planets', () => {
  it('counts their years', () => {
    const born = calendarToTdb(1990, 5, 12);
    const ages = agesElsewhere(born, born + 36 * DAYS_PER_JULIAN_YEAR);
    const of = (id: string) => ages.find((age) => age.id === id)!;
    expect(of('mars').age).toBeCloseTo(19.14, 2);
    expect(of('jupiter').age).toBeCloseTo(3.03, 2);
    expect(of('neptune').age).toBeLessThan(1);
    expect(of('saturn').next).toBeCloseTo(born + 2 * 10_755.699, 6);
  });
});

describe('local time', () => {
  it('goes from the clock on the wall to UTC and back', () => {
    const cases = [
      ['Asia/Manila', { year: 1990, month: 5, day: 12, hour: 8, minute: 30 }, '1990-05-12 00:30'],
      ['Asia/Kathmandu', { year: 1985, month: 1, day: 1, hour: 0, minute: 0 }, '1984-12-31 18:30'],
      [
        'America/New_York',
        { year: 1969, month: 7, day: 20, hour: 22, minute: 56 },
        '1969-07-21 02:56',
      ],
      ['Europe/Berlin', { year: 2020, month: 1, day: 5, hour: 12, minute: 0 }, '2020-01-05 11:00'],
    ] as const;
    for (const [zone, wall, utc] of cases) {
      const ms = utcOf(wall, zone);
      expect(new Date(ms).toISOString().slice(0, 16).replace('T', ' ')).toBe(utc);
      expect(civilAt(ms, zone)).toEqual({ ...wall, second: 0 });
    }
  });

  it('copes with hours that never were, or came twice', () => {
    // In Berlin the clocks jumped from 2 to 3 on 26 March 2000, and back from 3 to 2 on 29 October.
    const zone = 'Europe/Berlin';
    const skipped = utcOf({ year: 2000, month: 3, day: 26, hour: 2, minute: 30 }, zone);
    expect(new Date(skipped).toISOString()).toBe('2000-03-26T01:30:00.000Z');
    const twice = utcOf({ year: 2000, month: 10, day: 29, hour: 2, minute: 30 }, zone);
    expect(new Date(twice).toISOString()).toBe('2000-10-29T00:30:00.000Z');
  });

  it('counts whole years, also from a leap day', () => {
    const leap = { year: 2000, month: 2, day: 29 };
    expect(wholeYears(leap, { year: 2026, month: 2, day: 28 })).toBe(25);
    expect(wholeYears(leap, { year: 2026, month: 3, day: 1 })).toBe(26);
    expect(birthdayIn(leap, 2023)).toEqual({ year: 2023, month: 3, day: 1 });
    expect(birthdayIn(leap, 2024)).toEqual({ year: 2024, month: 2, day: 29 });
  });
});

describe('cities', () => {
  it('are found without accents, and by country', () => {
    expect(findCities(cities, 'sao paulo')[0].name).toBe('São Paulo');
    expect(findCities(cities, 'manila')[0].country).toBe('Philippines');
    expect(findCities(cities, 'san jose, costa')[0].country).toBe('Costa Rica');
    expect(findCities(cities, 'iceland')[0].name).toBe('Reykjavík');
    expect(findCities(cities, '  ')).toEqual([]);
    expect(findCities(cities, 'zzzz')).toEqual([]);
  });

  it('all have a time zone that this computer knows', () => {
    for (const zone of new Set(cities.map((city) => city.zone)))
      expect(() => civilAt(0, zone), zone).not.toThrow();
    expect(largestIn(cities, 'Asia/Manila')!.country).toBe('Philippines');
  });
});

describe('dates of birth', () => {
  it('survive the way to dynamical time and back', () => {
    const ms = Date.UTC(1955, 3, 18, 5, 0);
    expect(Math.abs(tdbToUtcMs(utcMsToTdb(ms)) - ms)).toBeLessThan(1);
  });
});
