import { beforeAll, describe, expect, it } from 'vitest';
import fixture from './fixtures/horizons-apophis-flyby.json';
import probe from './fixtures/horizons-osiris-apex.json';
import { magnitudeFrom } from '@/core/apophis/brightness.ts';
import { CITIES, nightOver } from '@/core/apophis/cities.ts';
import { APEX_PATH, apexAt, RAMSES_KM, ramsesFrom } from '@/core/apophis/escorts.ts';
import { EARTH_KM, FLYBY, passing } from '@/core/apophis/flyby.ts';
import {
  bellAt,
  besideOf,
  CAPTURE_KM,
  cloudAt,
  FINDINGS,
  KNOWN,
  oddsOf,
  pathScores,
  REAL,
  shareBelow,
} from '@/core/apophis/scare.ts';
import { apophisStepAt, apophisSteps } from '@/core/apophis/steps.ts';
import { apophisStory } from '@/core/apophis/story.ts';
import { civilAt } from '@/core/birthday/localTime.ts';
import { bodyById } from '@/core/bodies/index.ts';
import type { TumblingRotation } from '@/core/bodies/types.ts';
import { DEG } from '@/core/constants.ts';
import type { EphemerisStore } from '@/core/ephemeris/EphemerisStore.ts';
import { SolarSystem } from '@/core/ephemeris/SolarSystem.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, multiply, rotationX, rotationZ, transpose } from '@/core/math/mat3.ts';
import { turnAbout, turnedBetween } from '@/core/math/turns.ts';
import { distance, dot, length, sub, type Vec3 } from '@/core/math/vec3.ts';
import { tumblingOf } from '@/core/orientation/tumbling.ts';
import { calendarToTdb, tdbToUtcMs } from '@/core/time/index.ts';
import { loadStore } from './loadStore.ts';

let store: EphemerisStore;
let system: SolarSystem;
beforeAll(async () => {
  store = await loadStore();
  await store.loadPaths();
  for (const [tdb] of fixture.rows) await store.loadPlanets(tdb);
  system = new SolarSystem(store);
});

const [earth, apophis, sun] = [createState(), createState(), createState()];
/** From the Earth, ICRF. */
function fromEarth(tdb: number): { apophis: Vec3; motion: Vec3; sun: Vec3 } {
  system.stateAt('earth', tdb, earth);
  system.stateAt('apophis', tdb, apophis);
  system.stateAt('sun', tdb, sun);
  return {
    apophis: sub([0, 0, 0], apophis.position, earth.position),
    motion: sub([0, 0, 0], apophis.velocity, earth.velocity),
    sun: sub([0, 0, 0], sun.position, earth.position),
  };
}
const ecliptic = (way: Readonly<Vec3>): Vec3 => apply([0, 0, 0], ICRF_TO_ECLIPTIC, way);

describe('the path of Apophis past the Earth', () => {
  it.each(fixture.rows.map((row) => [row[0], row] as const))(
    'agrees with JPL Horizons on day %f',
    (tdb, [, x, y, z, vx, vy, vz]) => {
      const { apophis: place, motion } = fromEarth(tdb);
      expect(distance(place, [x, y, z])).toBeLessThan(1);
      expect(distance(motion, [vx, vy, vz])).toBeLessThan(1e-3);
    },
  );

  it('is closest where and when the story says', () => {
    const at = (seconds: number) => length(fromEarth(FLYBY.closest + seconds / 86_400).apophis);
    expect(at(0)).toBeCloseTo(38_011.4, 0);
    expect(at(-20)).toBeGreaterThan(at(0));
    expect(at(20)).toBeGreaterThan(at(0));
    expect(FLYBY.closest).toBeCloseTo(calendarToTdb(2029, 4, 13, 21, 45, 4), 4);
    expect(length(FLYBY.position) - EARTH_KM).toBeCloseTo(31_640, -1);
  });

  it('is a hyperbola around the Earth on that day', () => {
    expect(passing.bend / DEG).toBeCloseTo(27.19, 1);
    expect(passing.eccentricity).toBeCloseTo(4.254, 2);
    for (const hours of [-6, -1, 0, 1, 6]) {
      const real = ecliptic(fromEarth(FLYBY.closest + hours / 24).apophis);
      expect(distance(passing.at(hours / 24), real), `${hours} h`).toBeLessThan(5);
    }
    // Far away it is as fast as it came.
    const { gm } = passing;
    const energy = length(FLYBY.velocity) ** 2 / 2 - gm / length(FLYBY.position);
    expect(Math.sqrt(2 * energy)).toBeCloseTo(passing.speed, 3);
  });

  it('crosses the plane of the TV satellites outside of their ring, and is inside for 90 minutes', () => {
    const height = (hours: number) => fromEarth(FLYBY.closest + hours / 24).apophis[2];
    expect(height(-1.6)).toBeLessThan(0);
    expect(height(-1.5)).toBeGreaterThan(0);
    const away = (hours: number) => length(fromEarth(FLYBY.closest + hours / 24).apophis);
    expect(away(-1.55)).toBeCloseTo(53_100, -2.5);
    for (const side of [-1, 1]) {
      expect(away(side * 0.75)).toBeLessThan(42_164);
      expect(away(side * 0.77)).toBeGreaterThan(42_164);
    }
  });
});

describe('the scare of 2004', () => {
  it('shows as many paths that hit as the odds that were published', () => {
    for (const finding of FINDINGS) {
      const odds = oddsOf(finding);
      if (finding.oneIn) expect(1 / odds / finding.oneIn, finding.title).toBeCloseTo(1, 1);
      else expect(odds, finding.title).toBeLessThan(1e-4);
    }
  });

  it('draws as many of the 5,000 lines in red', () => {
    const scores = pathScores(5000);
    const red = (finding: (typeof FINDINGS)[number]) => {
      let count = 0;
      for (let i = 0; i < 5000; i++) {
        const along = finding.middle + finding.spread * scores[2 * i];
        const across = REAL.across + besideOf(finding.spread) * scores[2 * i + 1];
        if (Math.hypot(along, across) < CAPTURE_KM) count++;
      }
      return count;
    };
    expect(red(FINDINGS[0])).toBe(1);
    for (const finding of FINDINGS.slice(1, 4)) {
      expect(red(finding) / (5000 / finding.oneIn), finding.title).toBeCloseTo(1, 0.8);
    }
    for (const finding of FINDINGS.slice(4)) expect(red(finding), finding.title).toBe(0);
  });

  it('ends on the real path', () => {
    const { middle, spread } = cloudAt(KNOWN + 4);
    expect(middle).toBeCloseTo(REAL.along, 6);
    expect(Math.hypot(REAL.along, REAL.across)).toBeCloseTo(passing.aim, 6);
    // Radar of 2021: about 3 km, three standard deviations.
    expect(3 * spread).toBeLessThan(4);
  });

  it('spreads the paths like a bell', () => {
    expect(shareBelow(0)).toBeCloseTo(0.5, 7);
    expect(shareBelow(1.96)).toBeCloseTo(0.975, 4);
    for (const share of [0.001, 0.2, 0.5, 0.9])
      expect(shareBelow(bellAt(share))).toBeCloseTo(share, 6);
  });
});

describe('how bright it gets', () => {
  /** JPL Horizons, target 99942, from the middle of the Earth, apparent magnitude. */
  it.each([
    [calendarToTdb(2029, 4, 12, 0), 9.2],
    [calendarToTdb(2029, 4, 13, 0), 7.55],
    [calendarToTdb(2029, 4, 13, 12), 5.75],
    [calendarToTdb(2029, 4, 13, 18), 3.88],
    [calendarToTdb(2029, 4, 13, 20), 3.2],
    [calendarToTdb(2029, 4, 13, 21), 3.19],
    [calendarToTdb(2029, 4, 13, 22), 4.26],
  ])('on day %f: magnitude %f', (tdb, magnitude) => {
    const { apophis: place, sun: light } = fromEarth(tdb);
    expect(magnitudeFrom(place, light, [0, 0, 0])).toBeCloseTo(magnitude, 1);
  });

  it('shows it in the night over the Philippines, and best in the evening over Dakar', () => {
    const over = (id: string) => {
      const city = CITIES.find((one) => one.id === id)!;
      const night = nightOver(city, (tdb) => {
        const { apophis: place, sun: light } = fromEarth(tdb);
        return { apophis: ecliptic(place), sun: ecliptic(light) };
      })!;
      const { hour } = civilAt(tdbToUtcMs(night.best), city.zone);
      return { ...night, hour };
    };
    const manila = over('manila');
    expect((manila.to - manila.from) * 24).toBeGreaterThan(7);
    expect(manila.hour).toBe(3);
    const dakar = over('dakar');
    expect(dakar.hour).toBe(20);
    expect(dakar.altitude).toBeGreaterThan(60);
    expect(dakar.magnitude).toBeLessThan(manila.magnitude);
  });
});

describe('how it tumbles', () => {
  const tumbling = tumblingOf(bodyById('apophis')!.rotation as TumblingRotation);
  it('has the two periods that were measured', () => {
    const { swingDays, spinDays } = tumbling.before;
    expect(swingDays * 24).toBeCloseTo(27.3743, 3);
    expect(spinDays * 24).toBeCloseTo(262.17, 0);
  });

  it('comes out of the flyby within what the study of 2026 expects', () => {
    const { swingDays, spinDays, pole } = tumbling.after!;
    expect(swingDays * 24).toBeGreaterThan(24.5);
    expect(swingDays * 24).toBeLessThan(27.5);
    expect(spinDays * 24).toBeGreaterThan(230);
    expect(spinDays * 24).toBeLessThan(290);
    const tilt = Math.acos(dot(pole, tumbling.before.pole)) / DEG;
    expect(tilt).toBeGreaterThan(8);
    expect(tilt).toBeLessThan(11);
  });

  it('never jumps', () => {
    for (let hours = -40; hours < 40; hours += 0.25) {
      const [a, b] = [hours, hours + 1e-4].map((at) => tumbling.at(FLYBY.closest + at / 24).axes);
      a.forEach((value, i) => expect(Math.abs(value - b[i])).toBeLessThan(1e-4));
    }
  });
});

describe('turns', () => {
  it('go halfway between two directions, the short way around', () => {
    const [from, to] = [rotationZ(0.4), rotationZ(1.2)];
    turnedBetween(from, to, 0.5).forEach((x, i) => expect(x).toBeCloseTo(rotationZ(0.8)[i], 9));
    const other = multiply(rotationX(2.9), rotationZ(-1));
    turnedBetween(from, other, 0).forEach((x, i) => expect(x).toBeCloseTo(from[i], 9));
    turnedBetween(from, other, 1).forEach((x, i) => expect(x).toBeCloseTo(other[i], 9));
  });

  it('about an axis are undone by turning back', () => {
    const turn = turnAbout([0.6, 0, 0.8], 1.1);
    multiply(turn, transpose(turn)).forEach((x, i) => expect(x).toBeCloseTo(identity()[i], 9));
  });
});

describe('the probes', () => {
  it('OSIRIS-APEX passes the Earth 80 minutes after Apophis, 1,150 km above the ground', () => {
    let [closest, when] = [Infinity, 0];
    for (let tdb = FLYBY.closest; tdb < FLYBY.closest + 0.2; tdb += 1e-4) {
      const away = length(apexAt(tdb)!);
      if (away < closest) [closest, when] = [away, tdb];
    }
    expect(closest - EARTH_KM).toBeCloseTo(1152, -1);
    expect((when - FLYBY.closest) * 1440).toBeCloseTo(80, 0);
    expect(apexAt(APEX_PATH.from - 1)).toBeNull();
  });

  it.each(probe.rows)('OSIRIS-APEX is where Horizons has it on day %f', (tdb, x, y, z) => {
    const away = distance(apexAt(tdb)!, [x, y, z]);
    // Between two rows of its table it is a curve through both.
    expect(away).toBeLessThan(40);
  });

  it('Ramses keeps its distance and the Sun on one side', () => {
    for (const toSun of [
      [1, 0, 0],
      [0, 1, 0],
      [0.6, -0.8, 0],
    ] as Vec3[]) {
      const place = ramsesFrom(toSun);
      expect(length(place)).toBeCloseTo(RAMSES_KM, 9);
      expect(dot(place, toSun) / RAMSES_KM).toBeCloseTo(0.633, 2);
    }
  });
});

describe('the story of Apophis', () => {
  const { stages, stageStarts, seconds, valueAt } = apophisStory;

  it('has short texts and names that fit below the time bar', () => {
    for (const { id, name, text, seconds: long } of stages) {
      expect(text.length, id).toBeLessThan(260);
      expect(`${name}${text}`, id).not.toMatch(/[—–]/);
      // The bar is about 1,070 pixels wide, a letter 6.3, and there is room for two lines.
      const room = (1070 * long) / seconds - 6;
      const lines = name.split(' ').reduce<string[]>((all, word) => {
        const last = all.at(-1);
        if (last && 6.3 * `${last} ${word}`.length <= room) all[all.length - 1] = `${last} ${word}`;
        else all.push(word);
        return all;
      }, []);
      expect(lines.length, name).toBeLessThanOrEqual(2);
      for (const line of lines) expect(6.3 * line.length, name).toBeLessThanOrEqual(room);
    }
  });

  it('tells its steps in order, each long enough to read, with the time that they name', () => {
    for (const [i, { seconds: at, title, text }] of apophisSteps.entries()) {
      const next = apophisSteps[i + 1]?.seconds ?? seconds;
      expect(next - at, title).toBeGreaterThan(2.5);
      expect(title.length + text.length, title).toBeLessThan(180);
      expect(text, title).not.toMatch(/[—–]|\.\.\./);
      expect(apophisStepAt(at + 0.01).title).toBe(title);
    }
    const day = (title: string) =>
      apophisStory.valueAt(apophisSteps.find((step) => step.title === title)!.seconds);
    expect(day('21:45:04 UTC')).toBeCloseTo(0, 4);
    const moonward = fromEarth(FLYBY.closest + day('Closer than the Moon')).apophis;
    expect(length(moonward) / 384_400).toBeCloseTo(1, 2);
    const start = fromEarth(FLYBY.closest + day('30 hours to go')).apophis;
    expect(length(start) / 660_000).toBeCloseTo(1, 1);
  });

  it('never goes back in time', () => {
    for (let at = 0; at < seconds; at += 0.05) {
      expect(valueAt(at + 0.05)).toBeGreaterThan(valueAt(at));
    }
    expect(stages.map(({ start }) => start)).toEqual(stageStarts.map(valueAt));
  });
});
