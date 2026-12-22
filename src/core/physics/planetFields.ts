import { TAU } from '@/core/constants.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import {
  dipoleOf,
  fieldLine,
  type FieldLine,
  type Harmonics,
  planetField,
} from '@/core/physics/magneticField.ts';
import models from '@/core/physics/magneticModels.json';
import { BOW_SHOCK_NOSE, MAGNETOPAUSE_NOSE } from '@/core/physics/magnetosphere.ts';

/**
 * Planets with a magnetic field of their own. Coefficients (tools/magnetism builds the file):
 * Mercury: Anderson et al. 2012, JGR 117, E00L12. Earth: IGRF-14, and gufm1 before 1900 (Jackson et
 * al. 2000). Jupiter: JRM33, Connerney et al. 2022, JGR 127, e2021JE007055. Saturn: Cassini 11+, Cao
 * et al. 2020, Icarus 344, 113541. Uranus: Q3, Connerney et al. 1987, JGR 92, 15329. Neptune: O8,
 * Connerney et al. 1991, JGR 96, 19023.
 */
export type MagneticPlanet = keyof typeof models;

export interface Magnetosphere {
  /** Distance in radii at which the field holds off the solar wind, on the side of the Sun. */
  nose: number;
  /** Distance of the bow shock in front of it. */
  shock: number;
  /** How far the field lines are drawn, radii. Further out the solar wind bends them. */
  reach: number;
}

/** How much further out the shock stands at the Earth, used where no usual value was found. */
const SHOCK_RATIO = BOW_SHOCK_NOSE / MAGNETOPAUSE_NOSE;

/**
 * Noses: Mercury: Winslow et al. 2013. Jupiter: the closer of its two usual sizes, McComas et al.
 * 2014. Saturn: the same, Achilleos et al. 2008. Uranus and Neptune: the only crossings, by Voyager
 * 2, as listed with the shocks by Treumann & Jaroschek 2008, arXiv 0808.1701.
 */
export const magnetospheres: Record<MagneticPlanet, Magnetosphere> = {
  mercury: { nose: 1.45, shock: 1.96, reach: 1.45 },
  earth: { nose: MAGNETOPAUSE_NOSE, shock: BOW_SHOCK_NOSE, reach: 7.5 },
  jupiter: { nose: 63, shock: 63 * SHOCK_RATIO, reach: 12 },
  saturn: { nose: 22, shock: 22 * SHOCK_RATIO, reach: 12 },
  uranus: { nose: 18, shock: 23.5, reach: 10 },
  neptune: { nose: 26, shock: 34.9, reach: 11 },
};

/**
 * Planets without a field of their own. The solar wind stops at the top of their atmosphere, radii:
 * Venus: Zhang et al. 2007, Nature 450, 654. Mars: Vignes et al. 2000, GRL 27, 49.
 */
export const barePlanets = {
  venus: { obstacle: 1 + 300 / 6051.8, shock: 1.32 },
  mars: { obstacle: 1.29, shock: 1.64 },
} as const;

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
