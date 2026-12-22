import { describe, expect, it } from 'vitest';
import { J2000_JD, SECONDS_PER_DAY } from '@/core/constants.ts';
import { satelliteModels, satelliteSources } from '@/core/ephemeris/satellites/index.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { distance, length } from '@/core/math/vec3.ts';
import fixture from './fixtures/horizons-satellites.json';

type Triple = [number, number, number];

/**
 * Largest accepted distance from Horizons, km. Each is the largest error measured over
 * the fixture epochs, rounded up by 10 to 20 per cent. All are below 0.5 per cent of the
 * orbit radius. The fixture epochs were not used for fitting, except that Mimas was
 * fitted to samples that include its 1950 and 2000 epochs.
 */
const TOLERANCE_KM: Record<string, number> = {
  phobos: 3.5,
  deimos: 7,
  io: 220,
  europa: 100,
  ganymede: 230,
  callisto: 600,
  mimas: 500,
  enceladus: 900,
  tethys: 250,
  dione: 240,
  rhea: 250,
  titan: 230,
  hyperion: 6200,
  iapetus: 1000,
  miranda: 530,
  ariel: 370,
  umbriel: 1150,
  titania: 1300,
  oberon: 1300,
  triton: 110,
  nereid: 700,
  proteus: 65,
  charon: 1,
  nix: 150,
  hydra: 220,
};

const moons = Object.entries(fixture.moons);

describe('satellite positions against JPL Horizons', () => {
  it('covers every moon', () => {
    const ids = Object.keys(satelliteSources).sort();
    expect(Object.keys(fixture.moons).sort()).toEqual(ids);
    expect(Object.keys(satelliteModels).sort()).toEqual(ids);
    expect(Object.keys(TOLERANCE_KM).sort()).toEqual(ids);
  });

  it.each(moons)('%s', (id, { states }) => {
    const state = createState();
    expect(states.length).toBeGreaterThanOrEqual(2);
    for (const { jdTdb, position, velocity } of states) {
      expect(satelliteSources[id].stateAt(jdTdb - J2000_JD, state)).toBe(true);
      expect(distance(state.position, position as Triple)).toBeLessThan(TOLERANCE_KM[id]);
      const relative = distance(state.velocity, velocity as Triple) / length(velocity as Triple);
      // Charon tugs at Nix and Hydra within days, which a precessing ellipse leaves out:
      // little in position, but up to 1.4 m/s (0.9 per cent) in velocity.
      expect(relative).toBeLessThan(id === 'nix' || id === 'hydra' ? 0.01 : 0.005);
    }
  });
});

describe('satellite sources', () => {
  it.each(Object.keys(satelliteSources))('%s: velocity is the derivative of position', (id) => {
    const source = satelliteSources[id];
    const [before, now, after] = [createState(), createState(), createState()];
    const h = 60 / SECONDS_PER_DAY;
    for (const tdb of [-9000.25, 0, 9490.7]) {
      source.stateAt(tdb - h, before);
      source.stateAt(tdb, now);
      source.stateAt(tdb + h, after);
      const numeric = now.position.map((_, i) => (after.position[i] - before.position[i]) / 120);
      // The theories publish osculating velocities, hence not an exact match.
      expect(distance(now.velocity, numeric as Triple) / length(now.velocity)).toBeLessThan(0.002);
    }
  });

  it('does not depend on the order in which moons and dates are asked for', () => {
    const reference = createState();
    const again = createState();
    for (const source of Object.values(satelliteSources)) {
      source.stateAt(1234.5, reference);
      for (const other of Object.values(satelliteSources)) other.stateAt(-777, again);
      source.stateAt(1234.5, again);
      expect(again).toEqual(reference);
    }
  });

  it('keeps answering with bound orbits far outside the checked years', () => {
    const state = createState();
    const near = createState();
    for (const [id, source] of Object.entries(satelliteSources)) {
      for (const tdb of [-365_250, 365_250]) {
        expect(source.stateAt(tdb, state)).toBe(true);
        source.stateAt(0, near);
        const ratio = length(state.position) / length(near.position);
        expect(ratio, id).toBeGreaterThan(0.1);
        expect(ratio, id).toBeLessThan(10);
      }
    }
  });
});
