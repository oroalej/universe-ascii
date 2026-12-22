import { access, readFile } from 'node:fs/promises';
import {
  DataUtils,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  type WebGLRenderer,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Quality } from '@/app/Quality.ts';
import { TrailBuffer } from '@/app/TrailBuffer.ts';
import { start } from '@/core/background/jobs.ts';
import { bodies } from '@/core/bodies/index.ts';
import { drawNebula } from '@/core/cosmos/nebulaShapes.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState, type StateVector } from '@/core/ephemeris/types.ts';
import { finish } from '@/core/galaxy/structure.ts';
import { toHalfFloat } from '@/core/math/halfFloat.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { ShaderGate } from '@/render/ShaderGate.ts';
import { sphereFor, unitSphere } from '@/scene/spheres.ts';
import { loadStore } from './loadStore.ts';

/** What makes the app fast must not change what it shows. */

describe('the positions of a moment', () => {
  let system: SolarSystem;
  beforeAll(async () => {
    const store = await loadStore();
    await store.loadPaths();
    for (const year of [1986, 2026, 2199]) await store.loadPlanets(calendarToTdb(year, 7, 1));
    system = new SolarSystem(store);
  });

  it.each([1986, 2026, 2199])('are the same all at once as one by one, in %d', (year) => {
    const tdb = calendarToTdb(year, 7, 1);
    const states = new Map<string, StateVector>(bodies.map(({ id }) => [id, createState()]));
    const available = new Set<string>();
    system.statesAt(tdb, states, available);
    for (const { id } of bodies) {
      const alone = createState();
      expect(available.has(id), id).toBe(system.stateAt(id, tdb, alone));
      if (available.has(id)) expect(states.get(id), id).toEqual(alone);
    }
  });
});

describe('a trail that is worked out bit by bit', () => {
  const sample = (tdb: number, out: [number, number, number]) => {
    out[0] = Math.sin(tdb);
    out[1] = tdb;
    out[2] = tdb ** 2;
    return true;
  };
  const LENGTH = 400;
  const whole = (tdb: number, step: number) => {
    const trail = new TrailBuffer(LENGTH, sample);
    trail.update(tdb, step, 0, [0, 0, 0]);
    return trail;
  };

  it('grows in every frame, and ends up the same', () => {
    const trail = new TrailBuffer(LENGTH, sample);
    const counts: number[] = [];
    for (let frame = 0; frame < 40; frame++) {
      // No time at all still allows for some samples.
      trail.update(100 + frame * 0.01, 0.5, 0, [0, 0, 0], undefined, 0);
      counts.push(trail.count);
    }
    expect(counts[0]).toBeGreaterThan(1);
    expect(counts[0]).toBeLessThan(LENGTH);
    expect(counts.at(-1)).toBe(LENGTH);
    expect(counts).toEqual([...counts].sort((a, b) => a - b));
    expect(trail.positions).toEqual(whole(100.39, 0.5).positions);
  });

  it('keeps the old one in view until other steps are ready', () => {
    const trail = whole(100, 0.5);
    trail.update(100, 0.8, 0, [0, 0, 0], undefined, 0);
    expect(trail.step).toBe(0.5);
    expect(trail.count).toBe(LENGTH);
    for (let frame = 0; frame < 40; frame++) {
      trail.update(100, 0.8, 0, [0, 0, 0], undefined, 0);
      expect(trail.count).toBe(LENGTH);
    }
    expect(trail.step).toBe(0.8);
    expect(trail.positions).toEqual(whole(100, 0.8).positions);
  });

  it('only looks again for what was missing when new data arrives', () => {
    let first = 90;
    let calls = 0;
    const trail = new TrailBuffer(LENGTH, (tdb, out) => {
      calls++;
      return sample(tdb, out) && tdb >= first;
    });
    trail.update(100, 0.5, 0, [0, 0, 0]);
    expect(trail.count).toBe(22);
    first = -1e3;
    calls = 0;
    trail.update(100, 0.5, 1, [0, 0, 0]);
    expect(trail.count).toBe(LENGTH);
    // All but the 21 that were known, and where the body is now.
    expect(calls).toBe(LENGTH - 22 + 1);
  });
});

describe('work on another thread', () => {
  it('packs numbers in the way the graphics card reads them', () => {
    for (let i = -400; i <= 400; i++) {
      const value = Math.sign(i) * 1.055 ** (Math.abs(i) / 2) * 1e-3;
      expect(toHalfFloat(value), String(value)).toBe(DataUtils.toHalfFloat(value));
    }
    expect(toHalfFloat(0)).toBe(0);
  });

  it('draws the same nebula, and how much light it takes', () => {
    const made = finish(start('nebula', { id: 'orion', size: 20, meet: 3 }));
    expect(made.values).toEqual(finish(drawNebula('orion', 20)).values);
    expect(made.fullest).toBeGreaterThan(0);
    expect(made.columns).toHaveLength(400);
    expect(finish(start('nebula', { id: 'orion', size: 20, meet: null })).columns).toBeNull();
  });
});

describe('the page', () => {
  it('asks early for files that exist', async () => {
    const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    const early = [...page.matchAll(/href="(?:%BASE_URL%|\/node_modules\/)([^"]+)"/g)];
    expect(early).toHaveLength(3);
    for (const [found, path] of early) {
      const folder = found.includes('node_modules') ? 'node_modules' : 'public';
      await access(new URL(`../${folder}/${path}`, import.meta.url));
    }
  });
});

describe('spheres', () => {
  it('have flat sides that nobody can see', () => {
    for (let radius = 0.5; radius < 90; radius *= 1.1) {
      const sides = sphereFor(radius).parameters.widthSegments;
      expect(radius * (1 - Math.cos(Math.PI / sides))).toBeLessThan(0.11);
    }
    expect(sphereFor(500)).toBe(unitSphere);
  });
});

describe('shaders that are not ready', () => {
  const setUp = (count: number) => {
    const ready = new Set<unknown>();
    const compiled: unknown[] = [];
    const renderer = {
      compile: (object: Mesh) => compiled.push(object.material),
      properties: {
        get: (key: unknown) => ({ currentProgram: { isReady: () => ready.has(key) } }),
      },
    } as unknown as WebGLRenderer;
    const scene = new Scene();
    const meshes = Array.from({ length: count }, () => new Mesh(undefined, new ShaderMaterial()));
    scene.add(...meshes);
    const gate = new ShaderGate();
    const camera = new PerspectiveCamera();
    const shown = (all = false) => {
      const missing = gate.hold(renderer, scene, camera, all);
      const drawn = meshes.filter(({ material }) => material.visible).length;
      gate.release();
      expect(meshes.every(({ material }) => material.visible)).toBe(true);
      expect(missing).toBe(drawn < count);
      return drawn;
    };
    return { ready, compiled, meshes, shown, gate, renderer, scene, camera };
  };

  it('are left out of the picture until they are, and join in a few at a time', () => {
    const { ready, compiled, meshes, shown } = setUp(5);
    expect(shown()).toBe(0);
    expect(shown()).toBe(0);
    expect(compiled).toHaveLength(5);
    for (const { material } of meshes) ready.add(material);
    expect(shown()).toBe(3);
    expect(shown()).toBe(5);
    expect(compiled).toHaveLength(5);
  });

  it('are ordered again when a material changes', () => {
    const { ready, compiled, meshes, shown } = setUp(1);
    ready.add(meshes[0].material);
    expect(shown(true)).toBe(1);
    meshes[0].material.needsUpdate = true;
    ready.clear();
    expect(shown()).toBe(0);
    expect(compiled).toHaveLength(2);
  });

  it('are ordered one after the other for what is still hidden', () => {
    const { ready, compiled, meshes, gate, renderer, scene, camera } = setUp(2);
    const hidden = new Group();
    hidden.visible = false;
    scene.add(hidden.add(...meshes));
    const next = () => gate.prepareNext(renderer, scene, camera);
    expect(next()).toBe(false);
    expect(next()).toBe(false);
    expect(compiled).toEqual([meshes[0].material]);
    ready.add(meshes[0].material);
    expect(next()).toBe(false);
    ready.add(meshes[1].material);
    expect(next()).toBe(true);
    expect(compiled).toHaveLength(2);
  });
});

describe('detail that adapts to the computer', () => {
  const LOWEST = 3;
  /** Runs for some seconds. `work` is how long the graphics card takes for a frame at each level. */
  const run = (
    quality: Quality,
    seconds: number,
    work: readonly number[],
    { other = 0, tells = true, each = () => {} } = {},
  ) => {
    let changes = 0;
    for (let time = 0; time < seconds * 1000;) {
      const { level } = quality;
      // The screen shows a new picture every 16.7 ms at most.
      const interval = Math.ceil(Math.max(work[level], other) / 16.7 - 0.01) * 16.7;
      quality.sample(interval, tells ? work[level] : null);
      time += interval;
      if (quality.level !== level) changes++;
      each();
    }
    return changes;
  };

  it('stays full where the computer keeps up', () => {
    const quality = new Quality(LOWEST);
    expect(run(quality, 60, [12, 7, 6, 4])).toBe(0);
    expect(quality.level).toBe(0);
  });

  it.each([true, false])('settles where it runs smoothly, if the time is known: %s', (tells) => {
    const quality = new Quality(LOWEST);
    run(quality, 10, [60, 38, 14, 7], { tells });
    expect(quality.level).toBe(2);
    // It may try whether more works by now, but less and less often.
    const early = run(quality, 60, [60, 38, 14, 7], { tells });
    const late = run(quality, 60, [60, 38, 14, 7], { tells });
    expect(quality.level).toBe(2);
    expect(early).toBeLessThanOrEqual(tells ? 0 : 6);
    expect(late).toBeLessThanOrEqual(tells ? 0 : 2);
  });

  it('gets to the lowest level within seconds on a very slow computer', () => {
    const quality = new Quality(LOWEST);
    run(quality, 15, [400, 300, 200, 100]);
    expect(quality.level).toBe(LOWEST);
  });

  it('does not take detail away when something else is slow', () => {
    const known = new Quality(LOWEST);
    expect(run(known, 60, [4, 3, 2, 1], { other: 33 })).toBe(0);
    // Without knowing, it finds out that less detail does not help, and brings it back for good.
    const unknown = new Quality(LOWEST);
    run(unknown, 20, [4, 3, 2, 1], { other: 33, tells: false });
    expect(unknown.level).toBe(0);
    expect(run(unknown, 60, [4, 3, 2, 1], { other: 33, tells: false })).toBe(0);
  });

  it('comes back in a lighter view', () => {
    const quality = new Quality(LOWEST);
    run(quality, 15, [90, 60, 40, 14]);
    expect(quality.level).toBe(LOWEST);
    quality.restart();
    run(quality, 30, [6, 4, 3, 2]);
    expect(quality.level).toBe(0);
  });

  it('is full at once for somebody who does not want less', () => {
    const quality = new Quality(LOWEST);
    run(quality, 15, [90, 60, 40, 14]);
    quality.reset();
    expect(quality.level).toBe(0);
  });
});
