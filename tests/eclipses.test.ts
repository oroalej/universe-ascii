import { beforeAll, describe, expect, it } from 'vitest';
import { eclipseDates, upcomingEclipses } from '@/app/eclipseDates.ts';
import { DEG } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import {
  centralView,
  eclipseAtLunation,
  eclipsePath,
  hiddenShare,
  lunationAt,
  magnitudeAt,
  moonShadow,
  onMap,
  type ShadowSource,
  shadowCenter,
  shadowOutline,
  type SolarEclipse,
  type Track,
} from '@/core/physics/eclipse.ts';
import { calendarToTdb, formatUtc, jdToTdb, tdbToUtcMs, ttMinusUtc } from '@/core/time/index.ts';
import fixture from './fixtures/solar-eclipses.json';
import { loadStore } from './loadStore.ts';

let store: EphemerisStore;
let shadow: ShadowSource;
beforeAll(async () => {
  store = await loadStore();
  shadow = moonShadow(new SolarSystem(store));
});

const dynamical = (time: string) => jdToTdb(Date.parse(`${time}Z`) / 86_400_000 + 2_440_587.5);
/**
 * Degrees that the tables lie further east, because they assume another rotation of the Earth:
 * it turns 15.041 arcseconds per second.
 */
const eastward = (tdb: number, deltaT: number) =>
  ((deltaT - ttMinusUtc(tdbToUtcMs(tdb))) * 15.041) / 3600;

async function eclipseOn(tdb: number): Promise<SolarEclipse> {
  await store.loadPlanets(tdb);
  const eclipse = eclipseAtLunation(shadow, lunationAt(tdb));
  expect(eclipse).toBeTruthy();
  return eclipse!;
}

const turn = (degrees: number) => Math.abs(((((degrees + 180) % 360) + 360) % 360) - 180);

type Row = [string, number, string, number, number, number, number, number | null, number | null];

describe('NASA’s catalogue of solar eclipses', () => {
  it.each(fixture.catalog as Row[])(
    'lists %s',
    async (time, deltaT, type, gamma, magnitude, lat, lon, width, seconds) => {
      const tdb = dynamical(time);
      const eclipse = await eclipseOn(tdb);
      expect(eclipse.type).toBe(type);
      expect(Math.abs(eclipse.greatest - tdb) * 86_400).toBeLessThan(1);
      expect(Math.abs(eclipse.gamma - gamma)).toBeLessThan(0.0001);
      const peak = shadow(eclipse.greatest)!;
      const size = magnitudeAt(peak, eclipse.place, eclipse.central);
      if (eclipse.central || type === 'partial') {
        expect(Math.abs(size - magnitude)).toBeLessThan(0.0005);
      }
      const place = onMap(eclipse.place);
      // The catalogue rounds to whole degrees.
      expect(Math.abs(place.lat - lat)).toBeLessThan(0.6);
      const east = turn(place.lon + eastward(tdb, deltaT) - lon);
      expect(east * Math.cos(place.lat * DEG)).toBeLessThan(0.6);

      const view = centralView(shadow, eclipse.greatest);
      expect(view !== null).toBe(width !== null);
      if (!view || width === null || seconds === null) return;
      expect(Math.abs(view.seconds - seconds)).toBeLessThan(1);
      // The strip widens without limit where the shadow only grazes the Earth.
      expect(Math.abs(view.width! - width)).toBeLessThan(Math.abs(gamma) > 0.97 ? 40 : 2);
    },
  );
});

describe.each([
  ['2027-08-02', fixture.path2027],
  ['2026-08-12', fixture.path2026],
])('NASA’s path of %s', (day, { deltaT, rows, first, last }) => {
  const at = (time: string) => dynamical(`${day}T${time}`) + deltaT / 86_400;
  /** Km between a computed place and one from the table. */
  const apart = (place: Vec3, [lat, lon]: number[], tdb: number) => {
    const found = onMap(place);
    const north = found.lat - lat;
    const east = (found.lon + eastward(tdb, deltaT) - lon) * Math.cos(lat * DEG);
    return Math.hypot(north, east) * 111.2;
  };
  /** The place on a line closest to one from the table, which is given for other moments. */
  const nearest = (track: Track, wanted: number[], tdb: number) =>
    Math.min(
      ...track.points.slice(1).flatMap((point, i) => {
        const before = track.points[i];
        return Array.from({ length: 21 }, (_, k) =>
          apart(point.map((v, axis) => v + (before[axis] - v) * (k / 20)) as Vec3, wanted, tdb),
        );
      }),
    );

  it('runs down the middle within 2 km at every minute listed', async () => {
    await eclipseOn(at('12:00:00'));
    for (const [time, , , middle] of rows as [string, number[], number[], number[]][]) {
      const place = shadowCenter(shadow(at(time))!)!;
      expect(apart(place, middle, at(time)), time).toBeLessThan(2);
    }
  });

  it('has the same edges and ends', async () => {
    const eclipse = await eclipseOn(at('12:00:00'));
    const path = eclipsePath(shadow, eclipse)!;
    for (const [time, north, south] of rows as [string, number[], number[], number[]][]) {
      expect(nearest(path.left, north, at(time)), time).toBeLessThan(4);
      expect(nearest(path.right, south, at(time)), time).toBeLessThan(4);
    }
    expect(apart(path.center.points[0], first, path.start)).toBeLessThan(10);
    expect(apart(path.center.points.at(-1)!, last, path.end)).toBeLessThan(10);
    expect(path.center.points.every((point) => Math.abs(length(point) - 6367) < 12)).toBe(true);
  });
});

describe('the shadow of the Moon', () => {
  it('hides the whole Sun inside the outline, and less further out', async () => {
    const eclipse = await eclipseOn(calendarToTdb(2027, 8, 2));
    const peak = shadow(eclipse.greatest)!;
    expect(hiddenShare(peak, eclipse.place)).toBeCloseTo(1, 6);
    const outline = shadowOutline(peak, 16);
    for (const place of outline) {
      expect(hiddenShare(peak, place!)).toBeGreaterThan(0.999);
      expect(distance(place!, eclipse.place)).toBeGreaterThan(125);
      expect(distance(place!, eclipse.place)).toBeLessThan(140);
    }
    // Manila has no eclipse that day: it is outside the partial shadow.
    const manila: Vec3 = [-3184, 5291, 1593];
    expect(hiddenShare(peak, manila)).toBe(0);
  });

  it('misses the Earth at most new moons', async () => {
    await store.loadPlanets(calendarToTdb(2027, 6, 1));
    const first = lunationAt(calendarToTdb(2027, 1, 7));
    const found = Array.from({ length: 12 }, (_, i) => eclipseAtLunation(shadow, first + i));
    expect(
      found.flatMap((eclipse) => (eclipse ? [formatUtc(eclipse.greatest).slice(0, 10)] : [])),
    ).toEqual(['2027-02-06', '2027-08-02']);
  });

  it('is unknown while positions are not loaded', async () => {
    const empty = moonShadow(new SolarSystem(await loadStore()));
    expect(eclipseAtLunation(empty, 0)).toBeUndefined();
  });
});

describe('the list of eclipses', () => {
  it.each(eclipseDates)('has the right moment and kind for $id', async ({ tdb, type }) => {
    const eclipse = await eclipseOn(tdb);
    expect(Math.abs(eclipse.greatest - tdb) * 86_400).toBeLessThan(3);
    expect(eclipse.type).toBe(type);
  });

  it('leaves out none with a path until 2050', async () => {
    for (const year of [2027, 2050]) await store.loadPlanets(calendarToTdb(year, 1, 2));
    const [first, last] = [calendarToTdb(2027, 1, 1), calendarToTdb(2050, 12, 1)].map(lunationAt);
    const days: string[] = [];
    for (let lunation = first; lunation <= last; lunation++) {
      const eclipse = eclipseAtLunation(shadow, lunation);
      expect(eclipse).not.toBeUndefined();
      if (eclipse && eclipse.type !== 'partial')
        days.push(formatUtc(eclipse.greatest).slice(0, 10));
    }
    expect(eclipseDates.map(({ id }) => id)).toEqual(days);
  });

  it('starts with the next one', () => {
    const now = calendarToTdb(2026, 12, 22);
    expect(upcomingEclipses(now).map(({ id }) => id)).toHaveLength(8);
    expect(upcomingEclipses(now)[0].id).toBe('2027-02-06');
    expect(upcomingEclipses(calendarToTdb(2027, 8, 2, 9))[0].id).toBe('2027-08-02');
    expect(upcomingEclipses(calendarToTdb(2027, 8, 3))[0].id).toBe('2028-01-26');
  });
});
