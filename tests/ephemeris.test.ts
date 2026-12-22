import { beforeAll, describe, expect, it } from 'vitest';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem, SystemSnapshot } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { bodies, bodyById, gmOf, systemGm } from '@/core/bodies/index.ts';
import { distance, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { subPoint } from '@/core/orientation/index.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import fixture from './fixtures/de440-states.json';
import { loadStore } from './loadStore.ts';

type Row = [string, number, number, number, number, number, number, number];
const rows = fixture.rows as Row[];

let store: EphemerisStore;
beforeAll(async () => {
  store = await loadStore();
  await Promise.all([...new Set(rows.map((row) => row[1]))].map((tdb) => store.loadPlanets(tdb)));
  await store.loadPlanets(0);
});

describe('planet and Moon tracks', () => {
  it('match the JPL DE440 kernel to 0.5 km and 5 mm/s', () => {
    const state = createState();
    for (const [track, tdb, x, y, z, vx, vy, vz] of rows) {
      expect(store.stateAt(track, tdb, state), `${track} at ${tdb}`).toBe(true);
      expect(distance(state.position, [x, y, z]), `${track} at ${tdb}`).toBeLessThan(0.5);
      expect(distance(state.velocity, [vx, vy, vz]), `${track} at ${tdb}`).toBeLessThan(5e-6);
    }
  });

  it('are continuous across file boundaries', async () => {
    const boundary = store.manifest.planets.chunks[8].start;
    await store.loadPlanets(boundary - 1);
    await store.loadPlanets(boundary + 1);
    const before = createState();
    const after = createState();
    const seconds = 2e-6 * 86_400;
    for (const track of ['mercury', 'moon', 'jupiter-barycenter']) {
      store.stateAt(track, boundary - 1e-6, before);
      store.stateAt(track, boundary + 1e-6, after);
      const step = distance(before.position, after.position);
      expect(step).toBeLessThan(length(before.velocity) * seconds + 1);
    }
  });

  it('report missing data instead of guessing', async () => {
    const empty = await loadStore();
    expect(empty.stateAt('mercury', 0, createState())).toBe(false);
    expect(empty.stateAt('mercury', Number.NaN, createState())).toBe(false);
    expect(empty.stateAt('mercury', 1e9, createState())).toBe(false);
  });
});

describe('SolarSystem', () => {
  it('keeps each system centred on its DE440 barycentre', () => {
    const system = new SolarSystem(store);
    const barycenter = createState();
    const body = createState();
    for (const id of ['earth', 'jupiter', 'saturn', 'pluto']) {
      system.barycenterStateAt(id, 0, barycenter);
      const sum: Vec3 = [0, 0, 0];
      for (const part of bodies.filter(
        (b) => b.id === id || (b.kind === 'moon' && b.parent === id),
      )) {
        expect(system.stateAt(part.id, 0, body)).toBe(true);
        const offset = sub([0, 0, 0], body.position, barycenter.position);
        for (let i = 0; i < 3; i++) sum[i] += (offset[i] * gmOf(part.id)) / systemGm(id);
      }
      expect(length(sum), id).toBeLessThan(1e-3);
    }
  });

  it('puts Pluto about 2,130 km from the centre it shares with Charon', () => {
    const system = new SolarSystem(store);
    const pluto = createState();
    const barycenter = createState();
    system.stateAt('pluto', 0, pluto);
    system.barycenterStateAt('pluto', 0, barycenter);
    expect(distance(pluto.position, barycenter.position)).toBeGreaterThan(2000);
    expect(distance(pluto.position, barycenter.position)).toBeLessThan(2250);
  });

  it('turns the heart of Pluto away from Charon', async () => {
    // Longitude 0 faces Charon and the heart, Sputnik Planitia, is near 180, at the edges of the map.
    const system = new SolarSystem(store);
    const pluto = createState();
    const charon = createState();
    for (const tdb of [0, 9853]) {
      await store.loadPlanets(tdb);
      expect(system.stateAt('pluto', tdb, pluto)).toBe(true);
      expect(system.stateAt('charon', tdb, charon)).toBe(true);
      const toCharon = sub([0, 0, 0], charon.position, pluto.position);
      const below = subPoint(bodyById('pluto')!.rotation!, tdb, toCharon);
      expect(Math.abs(below.lon), `${tdb}`).toBeLessThan(2);
      expect(Math.abs(below.lat), `${tdb}`).toBeLessThan(2);
    }
  });

  it('has a position for every catalogued body today', async () => {
    const now = calendarToTdb(2026, 12, 22);
    await store.loadPlanets(now);
    await store.loadPaths();
    const snapshot = new SystemSnapshot(new SolarSystem(store));
    snapshot.update(now);
    expect(bodies.filter((body) => !snapshot.get(body.id)).map((body) => body.id)).toEqual([]);
  });
});
