import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import { BodyViews } from '@/app/BodyViews.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { AU_KM, J2000_JD, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import type { EphemerisManifest } from '@/core/ephemeris/manifest.ts';
import { PROBE_ERROR_KM } from '@/core/ephemeris/provenance.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import { crossings, regionOf } from '@/core/physics/heliosphere.ts';
import { calendarToTdb, utcMsToTdb } from '@/core/time/index.ts';
import fixture from './fixtures/horizons-probes.json';
import manifest from '../public/data/ephemeris/manifest.json';

const craft = bodies.filter((body) => body.spacecraft && !isSatellite(body));
let store: EphemerisStore;
let system: SolarSystem;

beforeAll(async () => {
  store = new EphemerisStore(manifest as EphemerisManifest, async (file) => {
    const { buffer } = new Uint8Array(await readFile(`public/data/ephemeris/${file}`));
    return buffer as ArrayBuffer;
  });
  system = new SolarSystem(store);
  await store.loadPaths();
});

async function positionOf(id: string, tdb: number): Promise<Vec3> {
  await store.loadPlanets(tdb);
  const state = createState();
  expect(system.stateAt(id, tdb, state), `${id} at ${tdb}`).toBe(true);
  return [...state.position];
}
const between = async (a: string, b: string, tdb: number): Promise<number> =>
  distance(await positionOf(a, tdb), await positionOf(b, tdb));

describe('telescopes and probes against JPL Horizons', () => {
  it('has a path and a tested error for every one of them', () => {
    const ids = craft.map((body) => body.id).sort();
    expect(manifest.spacecraft.map((pack) => pack.tracks[0].id).sort()).toEqual(ids);
    expect(Object.keys(PROBE_ERROR_KM).sort()).toEqual(ids);
    expect([...new Set(fixture.samples.map((sample) => sample.id))].sort()).toEqual(ids);
  });

  it.each(fixture.samples)('$id on JD $jd, a date left out of its path', async (sample) => {
    const tdb = sample.jd - J2000_JD;
    const position = await positionOf(sample.id, tdb);
    const center: Vec3 = sample.center === 'earth' ? await positionOf('earth', tdb) : [0, 0, 0];
    const error = distance(position, sample.position.map((v, i) => v + center[i]) as Vec3);
    expect(error).toBeLessThan(PROBE_ERROR_KM[sample.id]);
  });
});

describe('journeys', () => {
  it('start soon after the launch', () => {
    const state = createState();
    for (const { id, spacecraft } of craft) {
      const launch = utcMsToTdb(Date.parse(spacecraft!.launched));
      const { start } = store.spacecraftPack(id)!;
      expect(start, id).toBeGreaterThan(launch);
      expect(system.stateAt(id, launch - 1, state), id).toBe(false);
    }
  });

  it.each(crossings)('$probe is at its $edge when it crossed it', async ({ probe, tdb, au }) => {
    expect((await between(probe, 'sun', tdb)) / AU_KM).toBeCloseTo(au, 0);
    expect(regionOf(probe, tdb - 1, au)).not.toBe(regionOf(probe, tdb + 1, au));
  });

  it('passes the planets that they visited', async () => {
    // Closest approaches in km from the centre, from the mission pages of NASA.
    for (const [probe, planet, tdb, km] of [
      ['voyager-1', 'jupiter', calendarToTdb(1979, 3, 5, 12, 5), 349_000],
      ['voyager-1', 'saturn', calendarToTdb(1980, 11, 12, 23, 46), 184_300],
      ['voyager-2', 'uranus', calendarToTdb(1986, 1, 24, 17, 59), 107_000],
      ['voyager-2', 'neptune', calendarToTdb(1989, 8, 25, 3, 56), 29_240],
      ['new-horizons', 'pluto', calendarToTdb(2015, 7, 14, 11, 50), 13_700],
    ] as const) {
      const seen = await between(probe, planet, tdb);
      expect(Math.abs(seen / km - 1), `${probe} at ${planet}: ${seen}`).toBeLessThan(0.02);
    }
  });

  it('takes Voyager 1 a light-day away in November 2026', async () => {
    const lightDays = async (tdb: number) =>
      (await between('voyager-1', 'earth', tdb)) / SPEED_OF_LIGHT_KMS / 86_400;
    expect(await lightDays(calendarToTdb(2026, 11, 1))).toBeLessThan(1);
    expect(await lightDays(calendarToTdb(2026, 12, 1))).toBeGreaterThan(1);
  });

  it('brings Parker within 9.9 solar radii at 191 km/s', async () => {
    const tdb = calendarToTdb(2024, 12, 24, 11, 53);
    expect((await between('parker', 'sun', tdb)) / 695_700).toBeCloseTo(9.86, 1);
    const state = createState();
    system.stateAt('parker', tdb, state);
    expect(length(state.velocity)).toBeCloseTo(190.8, 0);
  });

  it('keeps the telescopes at L2 on the far side of the Earth', async () => {
    const tdb = calendarToTdb(2026, 12, 22);
    for (const { id, spacecraft } of craft) {
      if (!spacecraft?.lagrangePoint) continue;
      const beyond = (await between(id, 'sun', tdb)) - (await between('earth', 'sun', tdb));
      const side = spacecraft.lagrangePoint === 'L2' ? 1 : -1;
      expect((beyond * side) / 1e6, id).toBeGreaterThan(1);
      expect((beyond * side) / 1e6, id).toBeLessThan(1.8);
    }
  });
});

describe('telescopes and probes on screen', () => {
  const presence = (id: string, camera: Vec3, satellites = true) => {
    const views = new BodyViews();
    for (const view of views.list) view.available = true;
    views.get('earth')!.position = [AU_KM, 0, 0];
    views.updateCamera(camera, 1e-3, {
      ...{ sizeBoost: 1, focusId: 'sun', clockRate: 60, satellites },
    });
    return views.get(id)!.presence;
  };

  it('come into view where they belong', () => {
    expect(presence('jwst', [AU_KM + 5e6, 0, 0])).toBe(1);
    expect(presence('jwst', [AU_KM + 3e7, 0, 0])).toBe(0);
    expect(presence('kepler', [6 * AU_KM, 0, 0])).toBe(1);
    expect(presence('kepler', [30 * AU_KM, 0, 0])).toBe(0);
    expect(presence('voyager-1', [500 * AU_KM, 0, 0])).toBe(1);
    expect(presence('voyager-1', [500 * AU_KM, 0, 0], false)).toBe(0);
  });

  it('circle what the catalogue says', () => {
    for (const { parent, spacecraft } of craft) {
      expect(parent).toBe(spacecraft!.realm === 'near-earth' ? 'earth' : 'sun');
    }
    expect(bodyById('voyager-1')!.spacecraft!.realm).toBe('outbound');
  });
});
