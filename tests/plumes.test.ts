import { beforeAll, describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { longestRadius } from '@/core/bodies/shape.ts';
import { DEG } from '@/core/constants.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { cross, dot, length, sub } from '@/core/math/vec3.ts';
import { groundPoint, planetographicLatitude, subsolarPoint } from '@/core/orientation/index.ts';
import {
  escapeSpeed,
  flightSeconds,
  groundFrame,
  launchSpeed,
  leaning,
  pullOf,
} from '@/core/plumes/ballistics.ts';
import { geyserActivity, geysers, grainSpeeds } from '@/core/plumes/enceladus.ts';
import {
  activePlumes,
  hotSpotLight,
  hotSpots,
  isPlumeRecord,
  lokiLight,
  lokiPatera,
  plumes,
  plumesAt,
  plumeShare,
} from '@/core/plumes/io.ts';
import { darkPlumes, tritonState } from '@/core/plumes/triton.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import horizons from './fixtures/horizons-moon-plumes.json';
import { loadStore } from './loadStore.ts';

const [io, enceladus] = [bodyById('io')!, bodyById('enceladus')!];
const LIGHT_KMS = 299_792.458;

describe('sunlight on moons with plumes', () => {
  let system: SolarSystem;
  const dateOf = ([year, month, day, hour]: number[]) => calendarToTdb(year, month, day, hour);
  beforeAll(async () => {
    const store = await loadStore();
    for (const { ut } of horizons.subsolar) await store.loadPlanets(dateOf(ut));
    system = new SolarSystem(store);
  });

  it('comes from where JPL Horizons puts the Sun', () => {
    for (const { body, ut, lon, lat } of horizons.subsolar) {
      const [own, sun] = [createState(), createState()];
      const toSun = (tdb: number) => {
        expect(system.stateAt(body, tdb, own)).toBe(true);
        expect(system.stateAt('sun', tdb, sun)).toBe(true);
        return sub([0, 0, 0], sun.position, own.position);
      };
      const seen = dateOf(ut);
      const left = seen - length(toSun(seen)) / LIGHT_KMS / 86_400;
      const { radius, rotation } = bodyById(body)!;
      const shape = { equatorial: longestRadius(radius), polar: radius.polar };
      const found = subsolarPoint(rotation!, left, toSun(left));
      expect(planetographicLatitude(found.lat, shape), body).toBeCloseTo(lat, 2);
      // Horizons counts against the spin: to the west, but to the east on Triton, which spins backwards.
      const degrees = (body === 'triton' ? found.lon : -found.lon) + 720;
      expect(degrees % 360, body).toBeCloseTo(lon, 2);
    }
  });
});

describe('grains that fly like stones', () => {
  const pull = pullOf(io);

  it('leave the volcanoes of Io at the published speeds', () => {
    // Prometheus 0.5 km/s, and Pele 1 km/s: Wikipedia, "Volcanism on Io" and "Pele (volcano)".
    expect(launchSpeed(pull, 87)).toBeCloseTo(0.55, 1);
    expect(launchSpeed(pull, 300)).toBeCloseTo(0.96, 1);
    expect(escapeSpeed(pull)).toBeCloseTo(2.56, 2);
    expect(escapeSpeed(pullOf(enceladus))).toBeCloseTo(0.239, 3);
  });

  it('stay up as long as a simulation in small steps says', () => {
    for (const height of [20, 100, 426, 3000]) {
      let speed = launchSpeed(pull, height);
      let up = 0;
      let seconds = 0;
      const step = 0.05;
      do {
        speed -= (pull.gm / (pull.radius + up) ** 2) * step;
        up += speed * step;
        seconds += step;
      } while (up > 0);
      expect(flightSeconds(pull, launchSpeed(pull, height)) / seconds).toBeCloseTo(1, 2);
    }
  });

  it('lean from straight up, clockwise from north', () => {
    const frame = groundFrame(enceladus.radius, { lat: -80, lon: 40 });
    expect(dot(frame.north, [0, 0, 1])).toBeGreaterThan(0);
    expect(length(sub([0, 0, 0], cross([0, 0, 0], frame.east, frame.north), frame.up))).toBeCloseTo(
      0,
    );
    expect(dot(leaning(frame, 0, 77), frame.up)).toBeCloseTo(1);
    expect(dot(leaning(frame, 90, 0), frame.north)).toBeCloseTo(1);
    expect(dot(leaning(frame, 90, 90), frame.east)).toBeCloseTo(1);
    expect(dot(leaning(frame, 30, 200), frame.up)).toBeCloseTo(Math.cos(30 * DEG));
  });
});

describe('volcanoes on Io', () => {
  it('are at places that exist, with a name for each', () => {
    expect(hotSpots).toHaveLength(75);
    expect(new Set(plumes.map(({ id }) => id)).size).toBe(plumes.length);
    for (const { lat, lon } of [...hotSpots, ...plumes]) {
      expect(Math.abs(lat)).toBeLessThan(90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
    }
    for (const { height, reach } of plumes) {
      expect(height[0]).toBeGreaterThan(10);
      expect(height[1]).toBeGreaterThanOrEqual(height[0]);
      expect(reach ?? 150).toBeGreaterThan(100);
    }
  });

  it('glow below the plumes that two sources list', () => {
    for (const name of ['Prometheus', 'Amirani', 'Marduk', 'Pele', 'Zal']) {
      const plume = plumes.find((entry) => entry.name === name)!;
      const place = groundPoint(io.radius, plume);
      const apart = hotSpots.map((spot) =>
        length(sub([0, 0, 0], groundPoint(io.radius, spot), place)),
      );
      expect(Math.min(...apart), name).toBeLessThan(260);
    }
  });

  it('are those that spacecraft saw, on the days they were there', () => {
    const namesOn = (...date: [number, number, number]) =>
      activePlumes(calendarToTdb(...date)).map(({ plume }) => plume.id);
    expect(isPlumeRecord(calendarToTdb(1979, 3, 5))).toBe(true);
    expect(namesOn(1979, 3, 5)).toHaveLength(9);
    expect(namesOn(1979, 3, 5)[0]).toBe('pele');
    // Pele had gone quiet by the time Voyager 2 came.
    expect(namesOn(1979, 7, 9)).not.toContain('pele');
    expect(namesOn(2007, 3, 1)[0]).toBe('tvashtar');
    expect(isPlumeRecord(calendarToTdb(2026, 12, 22))).toBe(false);
  });

  it('are as many at once as each visit found, on the other dates', () => {
    const expected = plumes.reduce((sum, plume) => sum + plumeShare(plume), 0);
    expect(expected).toBeGreaterThan(7);
    expect(expected).toBeLessThan(12);
    let [sum, count] = [0, 0];
    for (let tdb = 9000; tdb < 60_000; tdb += 97) {
      const active = activePlumes(tdb);
      sum += active.length;
      count++;
      expect(plumesAt(tdb)).toHaveLength(plumes.length);
      for (const { height, plume } of active) {
        expect(height).toBeGreaterThanOrEqual(plume.height[0]);
        expect(height).toBeLessThanOrEqual(plume.height[1]);
      }
    }
    expect(Math.abs(sum / count - expected)).toBeLessThan(1.5);
  });

  it('start and stop within days, not at once', () => {
    let steepest = 0;
    let before = plumesAt(9000);
    for (let tdb = 9000.1; tdb < 9600; tdb += 0.1) {
      const now = plumesAt(tdb);
      now.forEach(({ strength }, i) => {
        steepest = Math.max(steepest, Math.abs(strength - before[i].strength));
      });
      before = now;
    }
    expect(steepest).toBeGreaterThan(0);
    expect(steepest).toBeLessThan(0.05);
  });

  it('light up more or less with their power, and Loki Patera in rounds', () => {
    const now = calendarToTdb(2026, 12, 22);
    for (const [index, spot] of hotSpots.entries()) {
      const light = hotSpotLight(spot, index, now);
      expect(light).toBeGreaterThan(0.05);
      expect(light).toBeLessThan(1.5);
    }
    expect(lokiPatera.name).toBe('Loki Patera');
    expect(lokiLight(calendarToTdb(2023, 3, 1))).toBeCloseTo(1);
    expect(lokiLight(calendarToTdb(2024, 3, 1))).toBeLessThan(0.25);
    expect(lokiLight(calendarToTdb(2024, 4, 9))).toBeCloseTo(26 / 135, 2);
  });
});

describe('geysers on Enceladus', () => {
  it('are a hundred, around the south pole, and lean less than the horizon', () => {
    expect(geysers).toHaveLength(100);
    expect(new Set(geysers.map(({ stripe }) => stripe)).size).toBeGreaterThanOrEqual(4);
    for (const { lat, lon, zenith, azimuth } of geysers) {
      expect(lat).toBeLessThan(-65);
      expect(lat).toBeGreaterThan(-90);
      expect(Math.abs(lon)).toBeLessThanOrEqual(180);
      expect(zenith).toBeLessThan(80);
      expect(azimuth).toBeLessThanOrEqual(360);
    }
  });

  it('throw out four times as much on the far side of the orbit', () => {
    expect(geyserActivity(Math.PI)).toBeCloseTo(1);
    expect(geyserActivity(0)).toBeCloseTo(0.25, 2);
    expect(geyserActivity(140 * DEG)).toBeCloseTo(geyserActivity(220 * DEG));
  });

  it('throw most grains too slowly to get away', () => {
    const speeds = grainSpeeds(pullOf(enceladus), 100);
    expect(speeds).toHaveLength(100);
    expect(speeds).toEqual([...speeds].sort((a, b) => a - b));
    expect(speeds[0]).toBeGreaterThan(0.2);
    expect(speeds[99]).toBeLessThan(1);
  });
});

describe('geysers on Triton', () => {
  it('are drawn when they were seen, and while it is summer in the south', () => {
    expect(darkPlumes.map(({ name }) => name)).toEqual(['Mahilani', 'Hili']);
    expect(tritonState(calendarToTdb(1989, 8, 25), -45)).toBe('seen');
    expect(tritonState(calendarToTdb(2026, 12, 22), -28.8)).toBe('possible');
    expect(tritonState(calendarToTdb(2080, 1, 1), 30)).toBe('unlikely');
  });
});
