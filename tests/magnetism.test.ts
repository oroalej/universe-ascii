import { describe, expect, it } from 'vitest';
import { fieldSources } from '@/app/magnetism.ts';
import { DAYS_PER_JULIAN_YEAR, DEG } from '@/core/constants.ts';
import { distance, dot, length, normalize, type Vec3 } from '@/core/math/vec3.ts';
import {
  dipoleOf,
  type FieldFunction,
  fieldLine,
  type FieldLine,
  planetField,
} from '@/core/physics/magneticField.ts';
import {
  barePlanets,
  evenly,
  harmonicsOf,
  type MagneticPlanet,
  magnetospheres,
} from '@/core/physics/planetFields.ts';
import {
  poleSwaps,
  sheetLatitude,
  SOURCE_SURFACE,
  solarFieldOf,
  solarHarmonics,
  solarState,
  spiralTurn,
} from '@/core/physics/solarField.ts';

const tdbOf = (year: number): number => (year - 2000) * DAYS_PER_JULIAN_YEAR;
const at = (field: FieldFunction, place: Readonly<Vec3>): Vec3 => {
  const out: Vec3 = [0, 0, 0];
  field(...(place as Vec3), out);
  return out;
};
const pointOf = ({ points }: FieldLine, i: number): Vec3 => [
  points[i * 3],
  points[i * 3 + 1],
  points[i * 3 + 2],
];

describe('the magnetic fields of the planets', () => {
  // Strength at the equator in nT and tilt in degrees, from the abstracts of the papers.
  it.each([
    ['mercury', 190, 0, 1],
    ['jupiter', 417_700, 10.25, 100],
    ['saturn', 21_141, 0, 1],
    ['uranus', 22_800, 58.6, 100],
    ['neptune', 14_200, 46.9, 100],
  ] as const)('have the published strength and tilt at %s', (id, strength, tilt, tolerance) => {
    const dipole = dipoleOf(harmonicsOf(id, 2026));
    expect(Math.abs(dipole.strength - strength)).toBeLessThanOrEqual(tolerance);
    expect(Math.acos(Math.min(1, Math.abs(dipole.pole[2]))) / DEG).toBeCloseTo(tilt, 0);
  });

  it('place the magnetic axis of Jupiter and Neptune at the published longitude', () => {
    const longitude = (id: MagneticPlanet, sign: number): number => {
      const { pole } = dipoleOf(harmonicsOf(id, 2026));
      return (Math.atan2(sign * pole[1], sign * pole[0]) / DEG + 360) % 360;
    };
    // West longitudes 196.4 and 72 degrees of the end where the lines come out.
    expect(longitude('jupiter', -1)).toBeCloseTo(360 - 196.38, 0);
    expect(longitude('neptune', -1)).toBeCloseTo(360 - 72, 0);
  });

  it('put the geomagnetic pole of the Earth where IGRF has it', () => {
    // World Data Center for Geomagnetism, Kyoto: 80.7 N 72.7 W in 2020, 78.7 N 68.8 W in 1900.
    for (const [year, latitude, west] of [
      [2020, 80.7, 72.7],
      [1900, 78.7, 68.8],
    ]) {
      const { pole } = dipoleOf(harmonicsOf('earth', year));
      expect(Math.asin(pole[2]) / DEG).toBeCloseTo(latitude, 0);
      expect(Math.abs(-Math.atan2(pole[1], pole[0]) / DEG - west)).toBeLessThan(0.6);
    }
  });

  it('give the Earth between 22,000 and 67,000 nT on its surface', () => {
    const field = planetField(harmonicsOf('earth', 2025));
    const sizes = Array.from({ length: 2000 }, (_, i) => length(at(field, evenly(i, 2000))));
    expect(Math.min(...sizes)).toBeGreaterThan(21_500);
    expect(Math.min(...sizes)).toBeLessThan(23_000);
    expect(Math.max(...sizes)).toBeGreaterThan(65_000);
    expect(Math.max(...sizes)).toBeLessThan(68_000);
  });

  it('point a compass north on the Earth and Mercury, and south on Jupiter and Saturn', () => {
    const north = (id: MagneticPlanet) => dipoleOf(harmonicsOf(id, 2026)).pole[2] > 0;
    expect(north('earth')).toBe(true);
    expect(north('mercury')).toBe(true);
    expect(north('jupiter')).toBe(false);
    expect(north('saturn')).toBe(false);
  });

  it('keep every edge behind its shock and beyond the lines', () => {
    for (const { nose, shock, reach } of Object.values(magnetospheres)) {
      expect(shock).toBeGreaterThan(nose);
      expect(reach).toBeLessThanOrEqual(nose);
    }
    for (const { obstacle, shock } of Object.values(barePlanets)) {
      expect(shock).toBeGreaterThan(obstacle);
    }
  });
});

describe('field lines', () => {
  it('follow a dipole along r = L sin² of the angle from the pole', () => {
    const field = planetField({ degree: 1, coefficients: [-1, 0, 0, 0] });
    const line = fieldLine(field, [4, 0, 0], { reach: 6 });
    for (let i = 0; i < line.length; i++) {
      const point = pointOf(line, i);
      const r = length(point);
      expect(r).toBeCloseTo(4 * (1 - (point[2] / r) ** 2), 1);
    }
    // It starts and ends on the surface, and runs from south to north, as a compass needle points.
    const [first, last] = [pointOf(line, 0), pointOf(line, line.length - 1)];
    expect(length(first)).toBeCloseTo(1, 1);
    expect(length(last)).toBeCloseTo(1, 1);
    expect(first[2]).toBeLessThan(0);
    expect(last[2]).toBeGreaterThan(0);
  });

  it.each(['earth', 'jupiter', 'uranus'] as const)('run along the field of %s', (id) => {
    const field = planetField(harmonicsOf(id, 2026));
    const line = fieldLine(field, [2.2, 0.4, 0.3], { reach: 12 });
    expect(line.length).toBeGreaterThan(20);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [pointOf(line, i - 1), pointOf(line, i)];
      if (distance(a, b) < 1e-3) continue;
      const step = normalize([0, 0, 0], b.map((value, axis) => value - a[axis]) as Vec3);
      const middle = a.map((value, axis) => (value + b[axis]) / 2) as Vec3;
      const along = normalize([0, 0, 0], at(field, middle));
      expect(dot(step, along)).toBeGreaterThan(0.99);
    }
  });

  it('are there for the Sun and every planet that shows some, outside the ground', () => {
    for (const { id, lines } of fieldSources) {
      const all = [...lines(tdbOf(2026.97))];
      expect(all.length, id).toBeGreaterThan(80);
      for (const line of all) {
        for (let i = 0; i < line.length; i++) {
          const r = length(pointOf(line, i));
          expect(Number.isFinite(r)).toBe(true);
          // Saturn is a tenth flatter at its poles.
          if (r < 0.88) expect.fail(`${id} has a line at ${r} radii`);
        }
      }
    }
  });
});

describe('the magnetic field of the Sun', () => {
  // Signs at the poles in quiet years: Wilcox Solar Observatory.
  it.each([
    [1986.7, -1],
    [1996.6, 1],
    [2008.9, -1],
    [2019.9, 1],
    [2026.97, -1],
  ])('points the right way at the poles in %d', (year, sign) => {
    const { north, south } = solarState(tdbOf(year));
    expect(Math.sign(north)).toBe(sign);
    expect(Math.sign(south)).toBe(-sign);
  });

  it('says what was measured, worked out or assumed', () => {
    const recordIn = (year: number) => solarState(tdbOf(year)).record;
    expect([1900, 2000, 2026].map(recordIn)).toEqual(['inferred', 'measured', 'assumed']);
  });

  it('knows the last and the next swap', () => {
    const { last, next } = poleSwaps(tdbOf(2026.97));
    expect(last).toEqual({ year: 2024.9, assumed: false });
    expect(next.assumed).toBe(true);
    expect(next.year).toBeCloseTo(2035.8, 1);
    expect(poleSwaps(tdbOf(1805)).last.year).toBeLessThan(poleSwaps(tdbOf(1805)).next.year);
  });

  it('stays usable over all dates of the app', () => {
    for (let year = 1800; year <= 2200; year += 0.7) {
      const { north, south, activity, tilt } = solarState(tdbOf(year));
      expect(Math.max(Math.abs(north), Math.abs(south))).toBeLessThan(8);
      expect(activity).toBeGreaterThanOrEqual(0);
      expect(activity).toBeLessThanOrEqual(1);
      expect(tilt).toBeGreaterThan(10);
      expect(tilt).toBeLessThan(75);
    }
  });

  it('runs straight out from the source surface on', () => {
    const field = solarFieldOf(solarHarmonics(tdbOf(2026.97)));
    for (const r of [SOURCE_SURFACE, 4]) {
      for (let i = 0; i < 40; i++) {
        const out = evenly(i, 40);
        const b = at(field, out.map((value) => value * r) as Vec3);
        expect(Math.abs(dot(normalize([0, 0, 0], b), out))).toBeCloseTo(1, 3);
      }
    }
  });

  it('winds into a spiral of about 45 degrees at the Earth', () => {
    // Parker 1958; at Venus about 36 and at Mars about 57 degrees.
    expect(Math.atan(spiralTurn(1)) / DEG).toBeCloseTo(47, 0);
    expect(Math.atan(spiralTurn(0.723)) / DEG).toBeCloseTo(38, 0);
    expect(Math.atan(spiralTurn(1.524)) / DEG).toBeCloseTo(59, 0);
    expect(sheetLatitude(30, Math.PI / 2) / DEG).toBeCloseTo(30, 6);
    expect(sheetLatitude(30, 0)).toBe(0);
  });
});
