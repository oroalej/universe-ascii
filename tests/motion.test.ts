import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusBody, followPaths, stopMotion, toggleMotion } from '@/app/actions.ts';
import { describePaths, moonReach, outerMoon } from '@/app/paths.ts';
import { GALAXY_CENTER, Simulation } from '@/app/Simulation.ts';
import { TrailBuffer } from '@/app/TrailBuffer.ts';
import { createMilkyWay } from '@/core/galaxy/milkyWay.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { distance, length, type Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM, SUN_GALACTIC_RADIUS_KPC, sunGalacticPath } from '@/core/physics/galacticOrbit.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { useSettings } from '@/state/settings.ts';
import { loadStore } from './loadStore.ts';

const NOW = calendarToTdb(2026, 12, 22);

describe('a trail with a shortened way forward', () => {
  const RADIUS = 5;
  /** A moon circling a planet that itself moves along a parabola. */
  const moon = (tdb: number, out: Vec3) => {
    out[0] = RADIUS * Math.cos(tdb);
    out[1] = RADIUS * Math.sin(tdb);
    out[2] = 0;
    return true;
  };
  const planet = (tdb: number, out: Vec3) => {
    out[0] = 1000 + 3 * tdb;
    out[1] = tdb * tdb;
    out[2] = 7;
    return true;
  };
  const drift: Vec3 = [0, 0, 40];
  const pointAt = (trail: TrailBuffer, i: number) =>
    [0, 1, 2].map((axis) => trail.positions[i * 3 + axis]) as Vec3;

  it.each([1, 0.5, 0.01])('keeps the orbit to scale at a factor of %d', (shortening) => {
    const trail = new TrailBuffer(32, moon, planet);
    const tdb = 20.3;
    trail.update(tdb, 0.25, 0, [0, 0, 0], { drift, shortening });
    const start = [1000 + 3 * tdb, tdb * tdb, 7];
    for (let i = 0; i < trail.length; i++) {
      const age = trail.ages[i];
      const then = tdb - age;
      // Where the planet's shortened path passes at that moment.
      const middle: Vec3 = [
        start[0] - 3 * age * shortening,
        start[1] + (then * then - tdb * tdb) * shortening,
        start[2] - 40 * age * shortening,
      ];
      expect(distance(pointAt(trail, i), middle)).toBeCloseTo(RADIUS, 3);
    }
  });

  it('gives the same result whether it is built at once or step by step', () => {
    const moving = new TrailBuffer(16, moon, planet);
    for (const tdb of [10, 10.4, 13.7, 11.2, 60, 59.9]) {
      const motion = { drift, shortening: 0.3 };
      moving.update(tdb, 0.5, 0, [0, 0, 0], motion);
      const fresh = new TrailBuffer(16, moon, planet);
      fresh.update(tdb, 0.5, 0, [0, 0, 0], motion);
      expect(moving.positions).toEqual(fresh.positions);
    }
  });
});

describe('the Sun', () => {
  it('loops around the centre of mass, up to about two of its own radii away', async () => {
    const store = await loadStore();
    const system = new SolarSystem(store);
    const state = createState();
    let nearest = Infinity;
    let furthest = 0;
    const speeds: number[] = [];
    for (let year = 1950; year <= 2050; year += 0.25) {
      const tdb = (year - 2000) * DAYS_PER_JULIAN_YEAR;
      await store.loadPlanets(tdb);
      expect(system.stateAt('sun', tdb, state)).toBe(true);
      const radii = length(state.position) / 695_700;
      nearest = Math.min(nearest, radii);
      furthest = Math.max(furthest, radii);
      speeds.push(length(state.velocity));
    }
    // Jupiter and Saturn on the same side push it out to 2.2 radii; on opposite sides, close to 0.
    expect(nearest).toBeLessThan(0.2);
    expect(furthest).toBeGreaterThan(1.9);
    expect(furthest).toBeLessThan(2.25);
    const mean = speeds.reduce((a, b) => a + b) / speeds.length;
    expect(mean).toBeGreaterThan(0.011);
    expect(mean).toBeLessThan(0.014);
  });

  it('circles the Galaxy in 220 to 250 million years, weaving in and out', () => {
    const path = sunGalacticPath(-600, 1201);
    expect(path[0]).toEqual({ myr: -0, position: [-SUN_GALACTIC_RADIUS_KPC, 0, 0.0208] });

    let turned = 0;
    let lap = 0;
    const radii: number[] = [];
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1].position;
      const [bx, by, bz] = path[i].position;
      // Clockwise seen from the north, so back in time it runs the other way.
      turned += Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
      if (lap === 0 && Math.abs(turned) >= 2 * Math.PI) lap = -path[i].myr;
      radii.push(Math.hypot(bx, by));
      expect(Math.abs(bz)).toBeLessThan(0.12);
    }
    expect(turned).toBeGreaterThan(0);
    expect(lap).toBeGreaterThan(220);
    expect(lap).toBeLessThan(250);
    expect(Math.min(...radii)).toBeGreaterThan(7.8);
    expect(Math.max(...radii)).toBeLessThan(9.8);
    expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(1);
  });

  it('keeps its angular momentum, and retraces its steps', () => {
    const swept = ([x, y]: Vec3, [u, v]: Vec3) => x * v - y * u;
    const path = sunGalacticPath(-600, 1201);
    const early = swept(path[0].position, path[1].position);
    const late = swept(path.at(-2)!.position, path.at(-1)!.position);
    expect(late / early).toBeCloseTo(1, 4);
    // Halving the step must not change the answer.
    const finer = sunGalacticPath(-600, 2401).at(-1)!.position;
    expect(distance(path.at(-1)!.position, finer)).toBeLessThan(1e-6);
  });
});

describe('the sketch of the Milky Way', () => {
  it('has finite points inside the disc, the same on every visit', () => {
    const { positions, colors } = createMilkyWay();
    expect(positions).toHaveLength(colors.length);
    expect(positions.length / 3).toBeGreaterThan(20_000);
    for (let i = 0; i < positions.length; i += 3) {
      const radius = Math.hypot(positions[i], positions[i + 1], positions[i + 2]);
      expect(radius).toBeLessThan(20);
    }
    expect(createMilkyWay().positions).toEqual(positions);
  });
});

describe('following paths', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice(url.indexOf('data/') + 5);
      return new Response(new Uint8Array(await readFile(`public/data/${file}`)));
    });
    useSettings.setState({ motion: null, galaxy: false, trueLength: false, focusId: 'sun' });
  });
  afterEach(() => vi.unstubAllGlobals());

  const start = async () => {
    const simulation = await Simulation.create(NOW);
    simulation.clock.playing = false;
    simulation.tick(1 / 60);
    return simulation;
  };
  const arrive = (simulation: Simulation) => {
    for (let t = 0; t < 4; t += 1 / 30) simulation.tick(1 / 30);
  };
  const paths = (simulation: Simulation, trueLength = false) =>
    describePaths(simulation, useSettings.getState().motion, trueLength)!;

  it('shortens the way forward enough to see the coils, unless asked not to', async () => {
    const simulation = await start();
    expect(describePaths(simulation, null, false)).toBeNull();
    followPaths(simulation, 'planets');
    arrive(simulation);
    const { subject, shortening, drift } = paths(simulation);
    expect(subject).toBe('planets');
    // Earth's coil: the way forward per year against the width of its orbit.
    const advance = (length(drift) * shortening * DAYS_PER_JULIAN_YEAR) / (2 * AU_KM);
    expect(advance).toBeGreaterThan(0.3);
    expect(advance).toBeLessThan(2);
    expect(paths(simulation, true).shortening).toBe(1);
  });

  it('follows the moons of a planet, and the loops of the Sun', async () => {
    const simulation = await start();
    for (const id of ['earth', 'jupiter', 'saturn', 'pluto']) {
      followPaths(simulation, { system: id });
      arrive(simulation);
      expect(paths(simulation).subject).toEqual({ system: id });
      expect(simulation.rig.distance).toBeGreaterThan(moonReach(simulation, id) * 2);
    }
    // Going to the Sun while everything moves shows its own path.
    focusBody(simulation, 'sun');
    arrive(simulation);
    expect(paths(simulation).subject).toBe('wobble');
    // Trails need to last for a few of Jupiter's years.
    expect(paths(simulation).spanDays).toBeGreaterThan(30 * DAYS_PER_JULIAN_YEAR);
  });

  it('knows which moon sets the width of a system', () => {
    const names = ['earth', 'mars', 'jupiter', 'saturn', 'neptune', 'venus'].map(
      (id) => outerMoon(id)?.id ?? null,
    );
    expect(names).toEqual(['moon', 'deimos', 'callisto', 'titan', 'triton', null]);
  });

  it('backs out to the Galaxy and returns to the solar system', async () => {
    const simulation = await start();
    followPaths(simulation, 'galaxy');
    arrive(simulation);
    expect(useSettings.getState().galaxy).toBe(true);
    expect(simulation.rig.focusId).toBe(GALAXY_CENTER);
    expect(simulation.rig.distance / KPC_KM).toBeCloseTo(30, 3);
    // The Sun is off to the side, 8 kpc from the centre.
    expect(length(simulation.rig.focusPosition) / KPC_KM).toBeCloseTo(SUN_GALACTIC_RADIUS_KPC, 6);

    focusBody(simulation, 'mars');
    arrive(simulation);
    expect(useSettings.getState().galaxy).toBe(false);
    expect(simulation.rig.distance).toBeLessThan(AU_KM);

    toggleMotion(simulation);
    expect(useSettings.getState().motion).toBe('galaxy');
    stopMotion(simulation);
    expect(useSettings.getState().motion).toBeNull();
  });
});
