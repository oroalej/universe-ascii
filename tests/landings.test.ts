import { beforeAll, describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { DEG, SECONDS_PER_DAY, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import {
  landingById,
  landingSites,
  landingsOn,
  touchdownTdb,
  type LandingSite,
} from '@/core/landings/index.ts';
import { apply, identity } from '@/core/math/mat3.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import {
  altitudeAt,
  bodyToIcrf,
  groundNormal,
  groundPoint,
  subsolarPoint,
} from '@/core/orientation/index.ts';
import { formatUtc, jdToTdb } from '@/core/time/index.ts';
import horizons from './fixtures/horizons-landings.json';
import { loadStore } from './loadStore.ts';

const siteOf = (id: string): LandingSite => landingById(id)!;

describe('the list of landings', () => {
  it('has places on bodies that turn in a known way', () => {
    expect(new Set(landingSites.map(({ id }) => id)).size).toBe(landingSites.length);
    for (const site of landingSites) {
      const body = bodyById(site.body);
      expect(body?.rotation, site.id).toBeTruthy();
      expect(bodyById(site.id), site.id).toBeUndefined();
      expect(site.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(Math.abs(site.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(site.lon)).toBeLessThanOrEqual(180);
      expect(site.sources.length).toBeGreaterThan(0);
      for (const text of [site.summary, site.note ?? 'None.']) {
        expect(text).toMatch(/^[A-Z].*\.$/);
        expect(text).not.toContain('\u2014');
      }
      const then = formatUtc(touchdownTdb(site)).slice(0, 10);
      expect(then, site.id).toBe(site.landed.slice(0, 10));
    }
  });

  it('is in order of date on every body', () => {
    for (const body of new Set(landingSites.map((site) => site.body))) {
      const times = landingsOn(body).map(touchdownTdb);
      expect(times, body).toEqual([...times].sort((a, b) => a - b));
    }
  });

  it('puts visitors next to what they visited', () => {
    const { radius } = bodyById('moon')!;
    const apart = (a: string, b: string) =>
      distance(groundPoint(radius, siteOf(a)), groundPoint(radius, siteOf(b)));
    // The crew of Apollo 12 walked to Surveyor 3, about 160 m away.
    expect(apart('apollo-12', 'surveyor-3')).toBeCloseTo(0.16, 1);
    expect(apart('luna-23', 'luna-24')).toBeLessThan(3);
  });
});

describe('places on the ground', () => {
  it('lie on the surface, with up at right angles to it', () => {
    for (const id of ['mars', 'eros', 'moon']) {
      const { radius } = bodyById(id)!;
      const at = groundPoint(radius, { lat: 40, lon: 25 });
      const up = groundNormal(radius, at);
      const north = sub([0, 0, 0], groundPoint(radius, { lat: 40.001, lon: 25 }), at);
      const east = sub([0, 0, 0], groundPoint(radius, { lat: 40, lon: 25.001 }), at);
      expect(dot(up, north) / length(north)).toBeCloseTo(0, 4);
      expect(dot(up, east) / length(east)).toBeCloseTo(0, 4);
      expect(length(at)).toBeLessThanOrEqual(longestRadius(radius));
    }
  });

  it.each(horizons.sites.map((entry) => [entry.site ?? entry.body, entry] as const))(
    'match JPL Horizons: %s',
    (_name, { body: id, site, lon, fromAxis, fromEquator, jdTdb, toCentre }) => {
      const { radius, rotation } = bodyById(id)!;
      const fixed: Vec3 = [
        fromAxis * Math.cos(lon * DEG),
        fromAxis * Math.sin(lon * DEG),
        fromEquator,
      ];
      // Titan is drawn a few hundred metres off the ball that was used for the question.
      if (site) expect(distance(groundPoint(radius, siteOf(site)), fixed)).toBeLessThan(0.5);
      const turned = apply([0, 0, 0], bodyToIcrf(rotation!, jdToTdb(jdTdb), identity()), fixed);
      const expected = toCentre.map((value) => -value) as Vec3;
      expect(distance(turned, expected)).toBeLessThan(id === 'moon' ? 0.2 : 0.05);
    },
  );
});

describe('the Sun at touchdown', () => {
  let store: EphemerisStore;
  beforeAll(async () => {
    store = await loadStore();
  });

  async function sunAt(id: string, wait = false) {
    const site = siteOf(id);
    const body = bodyById(site.body)!;
    const system = new SystemSnapshot(new SolarSystem(store));
    let tdb = touchdownTdb(site);
    await store.loadPlanets(tdb);
    system.update(tdb);
    if (wait) {
      const way = distance(system.get('earth')!.position, system.get(site.body)!.position);
      tdb += way / SPEED_OF_LIGHT_KMS / SECONDS_PER_DAY;
      system.update(tdb);
    }
    const toSun = sub([0, 0, 0], system.get('sun')!.position, system.get(site.body)!.position);
    const rotation = body.rotation!;
    const noon = subsolarPoint(rotation, tdb, toSun).lon;
    return {
      altitude: altitudeAt({ radius: body.radius, rotation }, site, tdb, toSun),
      /** By the Sun, in hours. */
      hour: ((site.lon - noon) / 15 + 36) % 24,
    };
  }

  // Apollo by the Numbers, NASA SP-4029, table "LM Lunar Landing".
  it.each([
    ['apollo-11', 10.8],
    ['apollo-12', 5.1],
    ['apollo-14', 10.3],
    ['apollo-15', 12.2],
    ['apollo-17', 13.0],
  ])('stood as high as NASA wrote down for %s', async (id, degrees) => {
    const { altitude } = await sunAt(id);
    expect(Math.abs(altitude - degrees)).toBeLessThan(0.4);
  });

  it('had climbed further when Apollo 16 landed six hours late', async () => {
    // The table gives the 11.9 degrees that were planned. The Sun climbs about half a degree an hour.
    const { altitude } = await sunAt('apollo-16');
    expect(altitude - 11.9).toBeGreaterThan(2.5);
    expect(altitude - 11.9).toBeLessThan(3.1);
  });

  // From the descriptions of the missions in the NASA PDS. The rovers' times are those of the signal.
  it.each([
    ['pathfinder', 2 + 58 / 60, false],
    ['spirit', 14 + 25 / 60, true],
    ['opportunity', 13 + 23 / 60, true],
  ])('gives the reported time of day on Mars for %s', async (id, hour, signal) => {
    const sun = await sunAt(id, signal);
    expect(Math.abs(sun.hour - hour)).toBeLessThan(0.05);
  });

  it('agrees with the clock of NASA’s Mars24 at every landing on Mars', async () => {
    for (const site of landingsOn('mars')) {
      const { hour } = await sunAt(site.id);
      const tdb = touchdownTdb(site);
      // Mean solar time at the prime meridian, Allison & McEwen 2000 with the update of Mars24.
      const meridian = (((tdb - 4.5) / 1.0274912517 + 44_796 - 0.0009626) % 1) * 24;
      const solar = meridian + site.lon / 15 + equationOfTime(tdb);
      expect(Math.abs(((hour - solar + 60) % 24) - 12), site.id).toBeLessThan(0.02);
    }
  });

  it('was up for the pictures from Venus and down for the Vegas', async () => {
    for (const id of ['venera-9', 'venera-10', 'venera-13', 'venera-14']) {
      expect((await sunAt(id)).altitude, id).toBeGreaterThan(50);
    }
    for (const id of ['vega-1', 'vega-2']) {
      expect((await sunAt(id)).altitude, id).toBeLessThan(-50);
    }
  });
});

/** Solar time minus mean time on Mars in hours, Allison & McEwen 2000, without the small pulls of planets. */
function equationOfTime(days: number): number {
  const anomaly = (19.3871 + 0.52402073 * days) * DEG;
  const center =
    (10.691 + 3e-7 * days) * Math.sin(anomaly) +
    0.623 * Math.sin(2 * anomaly) +
    0.05 * Math.sin(3 * anomaly) +
    0.005 * Math.sin(4 * anomaly);
  const season = (270.3871 + 0.524038496 * days + center) * DEG;
  const degrees =
    2.861 * Math.sin(2 * season) -
    0.071 * Math.sin(4 * season) +
    0.002 * Math.sin(6 * season) -
    center;
  return degrees / 15;
}
