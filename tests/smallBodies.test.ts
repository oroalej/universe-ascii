import { beforeAll, describe, expect, it } from 'vitest';
import { J2000_JD } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance, sub } from '@/core/math/vec3.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import visitors from './fixtures/horizons-interstellar.json';
import fixture from './fixtures/horizons-small-bodies.json';
import { loadStore } from './loadStore.ts';

/** Largest accepted distance from JPL Horizons, km. The default covers most bodies. */
const TOLERANCE_KM: Record<string, number> = {
  ceres: 300,
  encke: 1_600,
  // Its outgassing model in SBDB has a time delay that the integrator does not support, and the
  // comet passed close to Jupiter more than once in the period covered.
  'churyumov-gerasimenko': 280_000,
};

let store: EphemerisStore;
beforeAll(async () => {
  store = await loadStore();
  await store.loadPaths();
});

describe('integrated orbits against JPL Horizons', () => {
  for (const [id, jd, x, y, z] of fixture.rows as [string, number, number, number, number][]) {
    it(`${id} at JD ${jd}`, async () => {
      const tdb = jd - J2000_JD;
      await store.loadPlanets(tdb);
      const body = createState();
      const sun = createState();
      expect(store.stateAt(id, tdb, body)).toBe(true);
      expect(store.stateAt('sun', tdb, sun)).toBe(true);
      const relative = sub([0, 0, 0], body.position, sun.position);
      expect(distance(relative, [x, y, z])).toBeLessThan(TOLERANCE_KM[id] ?? 100);
    });
  }
});

describe('visitors from other stars against JPL Horizons', () => {
  for (const [id, jd, x, y, z] of visitors.rows as [string, number, number, number, number][]) {
    it(`${id} at JD ${jd}`, async () => {
      const body = createState();
      expect(store.stateAt(id, jd - J2000_JD, body)).toBe(true);
      // Around the visits the paths agree to the 1 km of their fit. The rest builds up over
      // centuries, at a thousand times the distance of the Earth from the Sun.
      const visiting = jd > 2_457_000 && jd < 2_462_000;
      expect(distance(body.position, [x, y, z])).toBeLessThan(visiting ? 2 : 140);
    });
  }
});

describe('Apophis in 2029', () => {
  it('passes 38,012 km from the centre of the Earth on 13 April, 21:46 UTC', async () => {
    const system = new SolarSystem(store);
    const noon = calendarToTdb(2029, 4, 13, 12);
    await store.loadPlanets(noon);
    const earth = createState();
    const apophis = createState();
    let best = { km: Infinity, tdb: 0 };
    for (let minute = 0; minute < 24 * 60; minute++) {
      const tdb = noon + minute / 1440;
      system.stateAt('earth', tdb, earth);
      system.stateAt('apophis', tdb, apophis);
      const km = distance(earth.position, apophis.position);
      if (km < best.km) best = { km, tdb };
    }
    expect(best.km).toBeGreaterThan(38_005);
    expect(best.km).toBeLessThan(38_020);
    expect(Math.abs(best.tdb - calendarToTdb(2029, 4, 13, 21, 46)) * 1440).toBeLessThan(2);
  });
});
