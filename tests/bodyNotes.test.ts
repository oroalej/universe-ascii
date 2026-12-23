import { beforeAll, describe, expect, it } from 'vitest';
import { bodies, bodyById } from '@/core/bodies/index.ts';
import { flybys, flybysOf } from '@/core/bodies/stories/flybys.ts';
import { bodyNotes } from '@/core/bodies/stories/index.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance } from '@/core/math/vec3.ts';
import { solarDay } from '@/core/physics/dayLength.ts';
import { loadStore } from './loadStore.ts';

describe('stories', () => {
  it('exist for every body, and for nothing else', () => {
    expect(Object.keys(bodyNotes).sort()).toEqual(bodies.map(({ id }) => id).sort());
  });

  it.each(Object.entries(bodyNotes))('of %s are short, and name their source', (_id, notes) => {
    const { stories, pages, others = [], found, named, visits = [] } = notes;
    expect(stories.length).toBeGreaterThan(0);
    expect(pages.length + others.length).toBeGreaterThan(0);
    expect(new Set(stories.map(([title]) => title)).size).toBe(stories.length);
    for (const [title, text] of stories) {
      expect(title).toMatch(/[^.]$/);
      expect(text, title).toMatch(/^[A-Z0-9].*[.]$/);
      expect(text.length, title).toBeLessThan(260);
    }
    // These are labels in a list, so they carry no full stop.
    for (const text of [found, named, ...visits.map(([, what]) => what)]) {
      if (text !== undefined) expect(text).toMatch(/[^.]$/);
    }
    expect(JSON.stringify(notes)).not.toMatch(/\u2014| - |'/);
  });

  it('say who found every natural body that was not always known', () => {
    for (const { id, kind } of bodies) {
      if (kind === 'spacecraft' || id === 'earth' || id === 'moon') continue;
      expect(bodyNotes[id].found, id).toBeDefined();
    }
  });
});

describe('flybys', () => {
  let system: SolarSystem;
  let load: (tdb: number) => Promise<void>;
  beforeAll(async () => {
    const store = await loadStore();
    await store.loadPaths();
    system = new SolarSystem(store);
    load = (tdb) => store.loadPlanets(tdb);
  });

  it.each(flybys)('$id is as close as published, at the published time', async (flyby) => {
    const { probe, body, tdb, km } = flyby;
    expect(bodyById(probe)?.spacecraft?.role).toBe('probe');
    await load(tdb);
    const [own, passed] = [createState(), createState()];
    const gap = (when: number): number => {
      expect(system.stateAt(probe, when, own) && system.stateAt(body, when, passed)).toBe(true);
      return distance(own.position, passed.position);
    };
    // Voyager 1 is 600 km off at Titan, which it nearly touched.
    expect(Math.abs(gap(tdb) - km)).toBeLessThan(Math.max(0.01 * km, 700));
    const minutes = Array.from({ length: 121 }, (_, i) => i - 60);
    const closest = minutes.reduce((a, b) => (gap(tdb + a / 1440) < gap(tdb + b / 1440) ? a : b));
    expect(Math.abs(closest)).toBeLessThan(5);
  });

  it('are listed with the probe and with the planet', () => {
    expect(flybysOf('voyager-2').map(({ body }) => body)).toContain('neptune');
    expect(flybysOf('neptune').map(({ probe }) => probe)).toEqual(['voyager-2']);
    expect(flybysOf('mars')).toEqual([]);
  });
});

describe('from sunrise to sunrise', () => {
  // Sidereal rotation, year and tilt, with the length of the day in the fact sheets of NASA NSSDCA.
  it.each([
    ['Mercury', 58.6462, 87.969, 0.03, 4222.6],
    ['Venus', 243.018, 224.701, 177.4, 2802],
    ['the Earth', 0.99727, 365.256, 23.4, 24],
    ['the Moon', 27.3217, 365.256, 6.7, 708.7],
    ['Mars', 1.02596, 686.98, 25.2, 24.6597],
  ])('on %s', (_name, rotation, year, tilt, hours) => {
    expect((solarDay(rotation, year, tilt) * 24) / hours).toBeCloseTo(1, 3);
  });
});
