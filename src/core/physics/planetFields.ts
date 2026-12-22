import type { RotationModel } from '@/core/bodies/types.ts';
import { DAYS_PER_JULIAN_YEAR, TAU } from '@/core/constants.ts';
import { apply, identity } from '@/core/math/mat3.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import {
  dipoleOf,
  fieldLine,
  type FieldLine,
  type Harmonics,
  planetField,
} from '@/core/physics/magneticField.ts';
import models from '@/core/physics/magneticModels.json';

/**
 * Planets with a magnetic field of their own. Coefficients (tools/magnetism builds the file):
 * Mercury: Anderson et al. 2012, JGR 117, E00L12. Earth: IGRF-14, and gufm1 before 1900 (Jackson et
 * al. 2000). Jupiter: JRM33, Connerney et al. 2022, JGR 127, e2021JE007055. Saturn: Cassini 11+, Cao
 * et al. 2020, Icarus 344, 113541. Uranus: Q3, Connerney et al. 1987, JGR 92, 15329. Neptune: O8,
 * Connerney et al. 1991, JGR 96, 19023.
 */
export type MagneticPlanet = keyof typeof models;

/** How far the field lines are drawn, radii. Further out the solar wind bends them. */
export const fieldReach: Record<MagneticPlanet, number> = {
  ...{ mercury: 1.45, earth: 7.5, jupiter: 12, saturn: 12, uranus: 10, neptune: 11 },
};

/**
 * Planets without a field of their own. The solar wind stops at the top of their atmosphere, radii:
 * Venus: Zhang et al. 2007, Nature 450, 654. Mars: Vignes et al. 2000, GRL 27, 49.
 */
export const obstacles = { venus: 1 + 300 / 6051.8, mars: 1.29 } as const;
export type BarePlanet = keyof typeof obstacles;

export const isBare = (id: string): id is BarePlanet => id in obstacles;
export const isMagnetic = (id: string): id is MagneticPlanet => id in models;

/** The field in nT as it was in a year; only the Earth's has been followed for long enough. */
export function harmonicsOf(id: MagneticPlanet, year: number): Harmonics {
  const model = models[id];
  const { epochs } = model;
  const degree = Math.round(Math.sqrt(epochs[0].length + 2.25) - 1.5);
  if (!('firstYear' in model)) return { degree, coefficients: epochs[0] };
  const at = Math.min(epochs.length - 1, Math.max(0, (year - model.firstYear) / model.yearsApart));
  const [before, after] = [epochs[Math.floor(at)], epochs[Math.ceil(at)]];
  const part = at % 1;
  return { degree, coefficients: before.map((value, i) => value + (after[i] - value) * part) };
}

/**
 * Where the magnetic north pole points at a moment, on the axes of the ICRF.
 * The model of Uranus has its z axis where the thumb of a right hand points that curls with the
 * spin. The IAU calls the other pole north.
 */
export function magneticAxis(id: MagneticPlanet, rotation: RotationModel, tdb: number): Vec3 {
  const { pole } = dipoleOf(harmonicsOf(id, 2000 + tdb / DAYS_PER_JULIAN_YEAR));
  const [x, y, z] = pole;
  const own: Vec3 = isFlipped(id) ? [x, -y, -z] : [x, y, z];
  return apply(own, bodyToIcrf(rotation, tdb, identity()), own);
}

export const isFlipped = (id: string): boolean => id === 'uranus';

/** Radius that the coefficients refer to, km. */
export const modelRadius = (id: MagneticPlanet): number => models[id].radius;

/** Two directions at right angles to a third. */
function across(axis: Readonly<Vec3>): [Vec3, Vec3] {
  const helper: Vec3 = Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const a = normalize([0, 0, 0], cross([0, 0, 0], helper, axis));
  return [a, cross([0, 0, 0], axis, a)];
}

/** How far out the big loops go, as shares of the reach on a logarithmic scale. */
const SHELLS = [0.16, 0.36, 0.56, 0.76, 0.96];
const LOOPS = 10;
/** Angles from the magnetic poles where lines start that the wind carries away. */
const OPEN = [4, 9];
const LOW_LINES = 70;

/** Places evenly spread over a ball. */
export function evenly(index: number, count: number): Vec3 {
  const z = 1 - (2 * index + 1) / count;
  const flat = Math.sqrt(1 - z * z);
  const turn = TAU * ((index * 0.618033988749895) % 1);
  return [flat * Math.cos(turn), flat * Math.sin(turn), z];
}

/** Moves a direction to the surface of a flattened planet. */
const onSurface = ([x, y, z]: Readonly<Vec3>, polar: number): Vec3 => {
  const size = 1 / Math.hypot(x, y, z / polar);
  return [x * size, y * size, z * size];
};

/**
 * Lines of a planet's field, one by one: big loops, lines that leave from the poles, and low ones
 * that show the uneven field near the surface.
 */
export function* planetLines(
  harmonics: Harmonics,
  reach: number,
  polar = 1,
): Generator<FieldLine, void, void> {
  const field = planetField(harmonics);
  const { pole } = dipoleOf(harmonics);
  const [a, b] = across(pole);
  const around = (along: number, off: number, turn: number): Vec3 =>
    [0, 1, 2].map(
      (i) => pole[i] * along + off * (a[i] * Math.cos(turn) + b[i] * Math.sin(turn)),
    ) as Vec3;
  const limits = { reach: reach * 1.25, polar };
  for (const [index, share] of SHELLS.entries()) {
    for (let i = 0; i < LOOPS; i++) {
      const turn = (TAU * (i + (index % 2) / 2)) / LOOPS;
      yield fieldLine(field, around(0, reach ** share, turn), limits);
    }
  }
  for (const side of [1, -1]) {
    for (const degrees of OPEN) {
      const angle = (degrees * TAU) / 360;
      const count = degrees === OPEN[0] ? 4 : 8;
      for (let i = 0; i < count; i++) {
        const start = around(side * Math.cos(angle), Math.sin(angle), (TAU * i) / count);
        yield fieldLine(field, onSurface(start, polar), limits);
      }
    }
  }
  for (let i = 0; i < LOW_LINES; i++) {
    const line = fieldLine(field, onSurface(evenly(i, LOW_LINES), polar), {
      ...{ reach: 1.7, step: 0.04, polar },
    });
    // Only what stays low. The rest looks like the big loops.
    let top = 0;
    for (let j = 0; j < line.length; j++) {
      const [x, y, z] = line.points.subarray(j * 3, j * 3 + 3);
      top = Math.max(top, Math.hypot(x, y, z));
    }
    if (top < 1.6 && line.length > 4) yield line;
  }
}
