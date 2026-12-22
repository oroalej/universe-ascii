import { describe, expect, it } from 'vitest';
import { bodyById } from '@/core/bodies/index.ts';
import { DEG, TAU } from '@/core/constants.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { dot, normalize, sub } from '@/core/math/vec3.ts';
import { magnetopauseAt } from '@/core/physics/magnetosphere.ts';
import { magneticAxis, obstacles } from '@/core/physics/planetFields.ts';
import {
  MARS_SHOCK,
  mercuryNose,
  NEPTUNE_DIP,
  SATURN_BEAT,
  shieldOf,
  shockAt,
  type ShieldedPlanet,
  type Surroundings,
  usualShields,
} from '@/core/physics/planetShields.ts';
import {
  HOURLY,
  metByEarth,
  windAtEarth,
  windAtPlanet,
  yearlyPressure,
} from '@/core/physics/solarWind.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import { loadStore } from './loadStore.ts';

const planets = Object.keys(usualShields) as ShieldedPlanet[];
/** Closest and furthest distances from the Sun, au. */
const RANGE: Record<ShieldedPlanet, [number, number]> = {
  ...{ mercury: [0.307, 0.467], venus: [0.718, 0.728], earth: [1, 1], mars: [1.381, 1.666] },
  ...{ jupiter: [4.95, 5.46], saturn: [9.0, 10.1], uranus: [18.3, 20.1], neptune: [29.8, 30.3] },
};
const middle = (id: ShieldedPlanet) => (RANGE[id][0] + RANGE[id][1]) / 2;
const around = (au: number, more?: Partial<Surroundings>): Surroundings => ({
  ...{ au, ahead: 0, attack: 45 * DEG },
  ...more,
});
const start = calendarToTdb(2026, 10, 21);
const hours = Array.from({ length: 27 * 24 }, (_, i) => start + i / 24);
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const swing = (values: readonly number[]) => Math.max(...values) / Math.min(...values);

describe('the solar wind at other planets', () => {
  it('is the wind of the Earth where the Earth is', () => {
    const tdb = HOURLY.start + 9.3;
    expect(metByEarth(tdb, { au: 1, ahead: 0 })).toBe(tdb);
    expect(windAtPlanet(tdb, { au: 1, ahead: 0 })).toEqual(windAtEarth(tdb));
  });

  it('comes later further out, and later to planets that are ahead of the Earth', () => {
    // 0.7 au at 400 km/s take 3.03 days, in which the Sun also turns past the Earth.
    expect(metByEarth(0, { au: 1.7, ahead: 0 })).toBeCloseTo(-3.03 * (1 + 27 / 365.25), 1);
    // A quarter of a turn is a quarter of 27 days.
    expect(metByEarth(0, { au: 1, ahead: TAU / 4 })).toBeCloseTo(-6.75, 9);
  });

  it('does not jump when a planet passes behind the Sun', () => {
    const [before, after] = [TAU / 2 - 1e-6, -TAU / 2 + 1e-6].map(
      (ahead) => windAtPlanet(HOURLY.start + 5.4, { au: 5.2, ahead }).pressure,
    );
    // Only the average of the year changes in those 27 days.
    expect(Math.abs(after / before - 1)).toBeLessThan(0.01);
  });

  it('is as strong as spacecraft found it', () => {
    const average = (au: number) =>
      mean(hours.map((tdb) => windAtPlanet(tdb, { au, ahead: 0 }).pressure));
    const usual = 2 / yearlyPressure(start);
    // Mercury: 14.3 nPa (Winslow et al. 2013). Jupiter: 0.081 and 0.100 in two stretches of Ulysses
    // (Ebert et al. 2014). Uranus: about 0.006 (Jasinski et al. 2025).
    expect(Math.abs(average(0.387) * usual - 14.3)).toBeLessThan(3);
    expect(Math.abs(average(5.2) * usual - 0.09)).toBeLessThan(0.03);
    expect(Math.abs(average(19.2) * usual - 0.006)).toBeLessThan(0.0015);
  });
});

describe('the shields of other planets', () => {
  it('have their published sizes in an ordinary wind', () => {
    const nose = (id: ShieldedPlanet) => usualShields[id].edge!.nose;
    // Winslow et al. 2013, McComas et al. 2014, Achilleos et al. 2008, Jasinski et al. 2025.
    expect(Math.abs(nose('mercury') - 1.45)).toBeLessThan(0.04);
    expect(Math.abs(nose('jupiter') - 63)).toBeLessThan(1);
    expect(Math.abs(nose('saturn') - 22)).toBeLessThan(0.7);
    expect(Math.abs(nose('uranus') - 22.2)).toBeLessThan(1);
    // Zhang et al. 2008 for the quiet Sun and Russell et al. 1988 for the active one, Hall et al. 2016.
    expect(Math.abs(shockAt('venus', 0) - (2.14 + 2.4) / 2)).toBeLessThan(0.06);
    expect(Math.abs(shockAt('mars', 0) - 2.46)).toBeLessThan(0.06);
    expect(shockAt('mercury', 0)).toBeGreaterThan(nose('mercury') * Math.SQRT2);
  });

  it('follow the formula for Mercury as other authors have worked it out', () => {
    // Cazzola et al. 2025, A&A: pressure and distance of the edge.
    for (const [pressure, expected] of [
      [4.2, 1.74],
      [10.45, 1.52],
      [13.5, 1.46],
    ]) {
      expect(mercuryNose(pressure)).toBeCloseTo(expected, 2);
    }
  });

  it('grow with the distance of Mercury from the Sun, the edge more than the shock', () => {
    const at = (au: number) => {
      const all = hours.map((tdb) => shieldOf('mercury', tdb, around(au)));
      return [mean(all.map(({ edge }) => edge!.nose)), mean(all.map(({ shock }) => shock))];
    };
    const [near, far] = [at(0.307), at(0.467)];
    // Nevsky et al. 2024: 12% and 3%.
    expect(Math.abs(far[0] / near[0] - 1.12)).toBeLessThan(0.02);
    expect(Math.abs(far[1] / near[1] - 1.03)).toBeLessThan(0.01);
  });

  it('answer to every gust, but not Venus and Mars', () => {
    for (const id of planets) {
      const all = hours.map((tdb) => shieldOf(id, tdb, around(middle(id))));
      const sizes = all.map(({ edge, shock }) => edge?.nose ?? shock);
      if (id === 'venus' || id === 'mars') expect(swing(sizes), id).toBeLessThan(1.01);
      else expect(swing(sizes), id).toBeGreaterThan(1.25);
    }
  });

  it('keep the shock in front of the edge in any wind, all the way around', () => {
    for (const id of planets) {
      const usual = usualShields[id];
      for (const au of RANGE[id]) {
        for (const attack of [0, 45, 90]) {
          for (let day = 0; day < 27; day += 0.5) {
            for (const year of [1991, 2009, 2026]) {
              const tdb = calendarToTdb(year, 6, 1) + day;
              const { edge, shock } = shieldOf(id, tdb, around(au, { attack: attack * DEG }));
              const size = shock / usual.shock;
              if (!edge) {
                expect(shock, id).toBeGreaterThan(obstacles[id as 'venus' | 'mars']);
                continue;
              }
              expect(edge.nose, id).toBeGreaterThan(1);
              for (let angle = 0; angle <= 150; angle += 15) {
                const r = magnetopauseAt(angle * DEG, edge);
                const x = r * Math.cos(angle * DEG);
                const outside = size * shockAt(id, x / size);
                if (angle === 0) expect(shock, id).toBeGreaterThan(r);
                else
                  expect(outside, `${id} at ${angle}`).toBeGreaterThan(r * Math.sin(angle * DEG));
              }
            }
          }
        }
      }
    }
  });

  it('beat with the turns of Saturn', () => {
    const tdb = start + 3;
    const beats = Array.from({ length: 40 }, (_, i) => {
      const { edge, wind } = shieldOf('saturn', tdb + i / 40, around(9.5));
      return edge!.nose * wind.pressure ** (1 / 5);
    });
    expect(swing(beats) - 1).toBeCloseTo((2 * SATURN_BEAT.share) / (1 - SATURN_BEAT.share), 2);
  });

  it('open and close at Uranus, and dip at Neptune, as the field turns', () => {
    const tdb = start + 3;
    const turned = (id: ShieldedPlanet, attack: number) =>
      shieldOf(id, tdb, around(middle(id), { attack: attack * DEG }));
    expect(turned('uranus', 90).edge!.flare).toBeCloseTo(0.45, 9);
    expect(turned('uranus', 0).edge!.flare).toBeCloseTo(0.75, 9);
    // Cairns et al. 1991: from 38.5 to 34.5 radii.
    const [across, poleOn] = [90, 0].map((attack) => turned('neptune', attack).shock);
    expect(poleOn / across).toBeCloseTo(34.5 / 38.5, 9);
    expect(NEPTUNE_DIP).toBeGreaterThan(0.1);
  });

  it('swell with the season on Mars', () => {
    const { nearest, furthest } = MARS_SHOCK;
    const [near, far] = [nearest, furthest].map(({ au }) => shieldOf('mars', start, around(au)));
    expect(near.shock / far.shock).toBeCloseTo(8984 / 8102, 6);
  });

  it('meet the wind at the angles that Voyager 2 found at Uranus', async () => {
    // Jasinski et al. 2025: 51 to 66 degrees between the magnetic axis and the wind in January 1986.
    const tdb = calendarToTdb(1986, 1, 24);
    const store = await loadStore();
    await store.loadPlanets(tdb);
    const [sun, uranus] = [createState(), createState()];
    expect(store.stateAt('sun', tdb, sun) && store.stateAt('uranus-barycenter', tdb, uranus)).toBe(
      true,
    );
    const toSun = normalize([0, 0, 0], sub([0, 0, 0], sun.position, uranus.position));
    const { rotation } = bodyById('uranus')!;
    const angles = Array.from({ length: 24 }, (_, i) => {
      const axis = magneticAxis('uranus', rotation!, tdb + i / 24);
      return Math.acos(Math.abs(dot(axis, toSun))) / DEG;
    });
    expect(Math.abs(Math.min(...angles) - 51)).toBeLessThan(3);
    expect(Math.abs(Math.max(...angles) - 66)).toBeLessThan(3);
  });
});
