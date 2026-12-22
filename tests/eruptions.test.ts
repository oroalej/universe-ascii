import { beforeAll, describe, expect, it } from 'vitest';
import { sun } from '@/core/bodies/catalog/sun.ts';
import { AU_KM, DEG } from '@/core/constants.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { applyTranspose, identity } from '@/core/math/mat3.ts';
import { length, sub } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import {
  cloudFront,
  cloudPoint,
  cloudRing,
  cloudWidth,
  shapeOfWidth,
  SOLAR_RADIUS_KM,
} from '@/core/physics/plasmaCloud.ts';
import {
  type Eruption,
  eruptionsBetween,
  flareClass,
  flareLight,
  flareLoops,
  flaresPerDay,
  fluxOf,
  isRecorded,
  longitudeFacingEarth,
  prominencesAt,
} from '@/core/physics/solarEruptions.ts';
import { STORM } from '@/core/physics/solarStorm.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { loadStore } from './loadStore.ts';

const MINUTE = 1 / 1440;
const degreesApart = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) / DEG;
const storm = eruptionsBetween(STORM.start - 1, STORM.end).filter(({ recorded }) => recorded);

describe('places on the Sun', () => {
  let system: SolarSystem;
  const dates = [
    calendarToTdb(1989, 3, 10),
    calendarToTdb(2024, 5, 8),
    calendarToTdb(2026, 12, 22),
  ];
  beforeAll(async () => {
    const store = await loadStore();
    await Promise.all(dates.map((tdb) => store.loadPlanets(tdb)));
    system = new SolarSystem(store);
  });

  it('are counted from the longitude that DE440 puts below the Earth', () => {
    for (const tdb of dates) {
      const [own, earth] = [createState(), createState()];
      system.stateAt('sun', tdb, own);
      system.stateAt('earth', tdb, earth);
      const toEarth = sub([0, 0, 0], earth.position, own.position);
      const [x, y] = applyTranspose([0, 0, 0], bodyToIcrf(sun.rotation!, tdb, identity()), toEarth);
      expect(degreesApart(longitudeFacingEarth(tdb), Math.atan2(y, x))).toBeLessThan(0.03);
    }
  });

  it('match JPL Horizons', () => {
    // Quantity 14 for target 10 as seen from 500@399. Horizons includes 8 minutes of light travel.
    for (const [day, longitude] of [
      [8, 340.025],
      [12, 287.136],
      [16, 234.237],
    ]) {
      const tdb = calendarToTdb(2024, 5, day) - 505 / 86_400;
      expect(degreesApart(longitudeFacingEarth(tdb), longitude * DEG)).toBeLessThan(0.05);
    }
  });

  it('put the group of spots of May 2024 in one place while the Sun turned by 100 degrees', () => {
    // Daily positions of region 13664 as NOAA reported them, listed by SpaceWeatherLive.
    const reported = [...[-52, -41, -28, -14, -2, 9, 24, 34, 48, 62, 75, 87]].map(
      (west, i) => longitudeFacingEarth(calendarToTdb(2024, 5, 3 + i)) + west * DEG,
    );
    const middle = reported[6];
    for (const longitude of reported) expect(degreesApart(longitude, middle)).toBeLessThan(6);
    // All flares of class X that week came from that group, which was about 20 degrees wide.
    const strong = storm.filter(({ flare }) => flare && flare.flux >= 1e-4);
    expect(strong).toHaveLength(12);
    for (const { place } of strong) {
      expect(degreesApart(place.longitude, middle)).toBeLessThan(12);
      expect(place.latitude / DEG).toBeGreaterThan(-23);
      expect(place.latitude / DEG).toBeLessThan(-13);
    }
  });
});

describe('the storm of May 2024', () => {
  it('has every flare and cloud of the published tables, and nothing made up', () => {
    expect(storm).toHaveLength(21);
    expect(storm.filter(({ cloud }) => cloud)).toHaveLength(19);
    const all = eruptionsBetween(STORM.start, STORM.end - 1e-6);
    expect(all.every(({ recorded }) => recorded)).toBe(true);
    expect(eruptionsBetween(STORM.end, STORM.end + 20).some(({ recorded }) => recorded)).toBe(
      false,
    );
  });

  it('peaks at the published minute, eight minutes of light travel earlier at the Sun', () => {
    const strongest = storm.reduce((a, b) => ((a.flare?.flux ?? 0) > (b.flare?.flux ?? 0) ? a : b));
    expect(flareClass(strongest.flare!.flux)).toBe('X8.7');
    const seen = strongest.flare!.peak + 499 / 86_400;
    expect(Math.abs(seen - calendarToTdb(2024, 5, 14, 16, 51))).toBeLessThan(0.1 * MINUTE);
  });

  it('reaches the Earth when the storm began', () => {
    // The shock arrived on 10 May at 17:05 UTC. The first clouds had merged by then.
    const arrival = calendarToTdb(2024, 5, 10, 17, 5);
    const from = calendarToTdb(2024, 5, 8, 20);
    const cloud = eruptionsBetween(from, from + 0.2)[0].cloud!;
    let tdb = cloud.start;
    while (cloudFront(cloud, tdb).distance < 1.01 * AU_KM) tdb += 0.01;
    expect(Math.abs(tdb - arrival) * 24).toBeLessThan(1.5);
  });
});

describe('a cloud', () => {
  const flight = { start: 0, seen: 0.05, speed: 1200 };

  it('flies without jumps, and the wind slows it down', () => {
    let last = cloudFront(flight, 0);
    for (let tdb = 0.001; tdb < 4; tdb += 0.001) {
      const next = cloudFront(flight, tdb);
      const step = next.distance - last.distance;
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(1.02 * 86.4 * Math.max(last.speed, next.speed) + 1);
      last = next;
    }
    expect(last.speed).toBeGreaterThan(425);
    expect(last.speed).toBeLessThan(700);
    const slow = cloudFront({ ...flight, speed: 250 }, 4);
    expect(slow.speed).toBeGreaterThan(300);
    expect(slow.speed).toBeLessThan(425);
  });

  it('has the front, the width and the closed skin of the published shape', () => {
    for (const shape of [
      { halfAngle: 0.5, ratio: 0.32 },
      { halfAngle: 0.66, ratio: 0.92 },
      { halfAngle: 0, ratio: 0.28 },
    ]) {
      const top = cloudPoint(cloudRing(shape, 0), 0);
      expect(top[0]).toBeCloseTo(0, 9);
      expect(top[1]).toBeCloseTo(1, 9);
      // On the axis the tube is as thick as the ratio times the distance of its middle.
      expect(cloudRing(shape, 0).radius).toBeCloseTo(shape.ratio / (1 + shape.ratio), 6);
      let widest = 0;
      let last = cloudRing(shape, -1);
      for (let place = -1; place <= 1; place += 0.005) {
        const ring = cloudRing(shape, place);
        expect(
          Math.hypot(ring.center[0] - last.center[0], ring.center[1] - last.center[1]),
        ).toBeLessThan(0.03);
        expect(Math.abs(ring.radius - last.radius)).toBeLessThan(0.03);
        last = ring;
        const [x, y] = cloudPoint(ring, 0);
        if (Math.hypot(x, y) > 0.01) widest = Math.max(widest, Math.atan2(Math.abs(x), y));
      }
      expect((2 * widest) / DEG).toBeCloseTo(cloudWidth(shape), 0);
    }
    for (const width of [20, 47, 110])
      expect(cloudWidth(shapeOfWidth(width))).toBeCloseTo(width, 6);
  });
});

describe('flares', () => {
  it('have the class of their strength', () => {
    for (const name of ['C3.0', 'M9.9', 'X1.0', 'X8.7', 'X14.0']) {
      expect(flareClass(fluxOf(name))).toBe(name);
    }
    expect(flareClass(9.97e-6)).toBe('M1.0');
  });

  it('flash up, fade, and leave loops behind that grow and cool', () => {
    const flare = { start: 0, peak: 13 * MINUTE, flux: 1e-4 };
    expect(flareLight(flare, 0)).toBe(0);
    expect(flareLight(flare, flare.peak)).toBe(1);
    expect(flareLight(flare, flare.peak + 14 * MINUTE)).toBeCloseTo(0.5, 6);
    const [early, late] = [flareLoops(flare, 0.02)!, flareLoops(flare, 0.12)!];
    expect(late.height).toBeGreaterThan(early.height);
    expect(late.heat).toBeLessThan(early.heat);
    expect(flareLoops(flare, 1)).toBeNull();
  });
});

describe('eruptions on other dates', () => {
  const from = calendarToTdb(2014, 1, 1);
  const busy = eruptionsBetween(from, from + 365);
  const quiet = eruptionsBetween(calendarToTdb(2019, 9, 1), calendarToTdb(2020, 3, 1));
  const clouds = (all: Eruption[]) => all.flatMap(({ cloud }) => cloud ?? []);

  it('are as frequent as on average', () => {
    const strong = busy.filter(({ flare }) => flare && flare.flux >= 1e-5).length;
    expect(strong).toBeGreaterThan(200);
    expect(strong).toBeLessThan(450);
    expect(flaresPerDay(1, 1e-5) * 365).toBeCloseTo(340, -1);
    // LASCO sees 0.5 a day in quiet years, and up to 6 when it also counts the faintest.
    expect(clouds(busy).length / 365).toBeGreaterThan(2);
    expect(clouds(busy).length / 365).toBeLessThan(6);
    expect(clouds(quiet).length / 182).toBeGreaterThan(0.2);
    expect(clouds(quiet).length / 182).toBeLessThan(0.9);
  });

  it('are as fast as on average', () => {
    const mean = (all: Eruption[]) =>
      clouds(all).reduce((sum, { speed }) => sum + speed, 0) / clouds(all).length;
    expect(mean(busy)).toBeGreaterThan(420);
    expect(mean(busy)).toBeLessThan(650);
    expect(mean(quiet)).toBeGreaterThan(200);
    expect(mean(quiet)).toBeLessThan(350);
  });

  it('are the same on every visit, in order', () => {
    const again = eruptionsBetween(from, from + 365);
    expect(again.map(({ id }) => id)).toEqual(busy.map(({ id }) => id));
    expect(new Set(busy.map(({ id }) => id)).size).toBe(busy.length);
    for (let i = 1; i < busy.length; i++) {
      expect(busy[i].start).toBeGreaterThanOrEqual(busy[i - 1].start);
    }
    expect(busy.some(({ start }) => isRecorded(start))).toBe(false);
  });

  it('take a prominence with them that was hanging there before', () => {
    const lifted = busy.filter(({ flare }) => !flare).slice(0, 20);
    expect(lifted).toHaveLength(20);
    for (const { start, place } of lifted) {
      const at = (tdb: number) =>
        prominencesAt(tdb).find((other) => other.place.longitude === place.longitude);
      expect(at(start - 1)?.lift).toBe(0);
      expect(at(start - 0.03)!.lift).toBeGreaterThan(20_000);
      expect(at(start + 0.05)!.lift).toBeGreaterThan(at(start)!.lift);
      expect(at(start + 1)).toBeUndefined();
    }
  });

  it('leave prominences of the sizes that were measured', () => {
    const all = [0, 120, 240].flatMap((later) => prominencesAt(from + later));
    expect(all.length / 3).toBeGreaterThan(20);
    for (const { length: size, height, light, place } of all) {
      expect(size).toBeGreaterThanOrEqual(25_000);
      expect(size).toBeLessThanOrEqual(500_000);
      expect(height).toBeGreaterThanOrEqual(25_000);
      expect(height).toBeLessThanOrEqual(150_000);
      expect(light).toBeGreaterThanOrEqual(0);
      expect(Math.abs(place.latitude)).toBeLessThan(66 * DEG);
    }
    expect(length([SOLAR_RADIUS_KM, 0, 0])).toBe(695_700);
  });
});
