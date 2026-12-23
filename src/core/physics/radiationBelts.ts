import { DEG } from '@/core/constants.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { dipoleOf, type Harmonics, slot } from '@/core/physics/magneticField.ts';

/**
 * Belts of fast particles that the field of a planet holds. Places in them are told by the field line: `l`
 * is how far out it crosses the magnetic equator, in radii of the planet, and the latitude is the magnetic
 * one. How many particles there are is a level from 0 to 1 on a logarithmic scale.
 */
export type BeltPlanet = 'earth' | 'jupiter' | 'saturn' | 'uranus' | 'neptune';
export const KINDS = ['ions', 'electrons'] as const;
export type Kind = (typeof KINDS)[number];

/** A level at a distance; in between it changes smoothly. */
type Knot = readonly [l: number, level: number];
/** A moon or ring that takes particles away: how wide its gap is, and how much of the level it leaves. */
type Gap = readonly [l: number, width: number, left: number];

interface BeltShape {
  /** What is drawn ends here. */
  reach: number;
  knots: Record<Kind, readonly Knot[]>;
  gaps: Partial<Record<Kind, readonly Gap[]>>;
  /** How closely the particles keep to the equator: their number falls with this power of the field. */
  hold: number;
}

/** Factors of ten between levels 0 and 1. */
export const DECADES: Record<Kind, number> = { ions: 4, electrons: 3.7 };

/** Distances of moons and ring edges, radii at the equator: JPL SSD and NASA NSSDCA. */
const SATURN = {
  rings: 2.27,
  prometheus: 2.33,
  janus: 2.51,
  mimas: 3.08,
  enceladus: 3.95,
  tethys: 4.89,
};

/**
 * Where the peaks and gaps are has been measured. How high the peaks are compared with each other is only
 * roughly known, and the levels are estimates.
 */
export const beltShapes: Record<Exclude<BeltPlanet, 'earth'>, BeltShape> = {
  // Roussos & Kollmann 2020 (arXiv 2006.14682); innermost electrons: Bolton et al. 2002, Nature 415, 987.
  jupiter: {
    reach: 10,
    knots: {
      ions: [
        [1.12, 0],
        [1.25, 0.55],
        [1.5, 0.66],
        [1.76, 0.5],
        [1.81, 0.24],
        [1.88, 0.7],
        [2.05, 0.9],
        [2.45, 0.7],
        [3, 0.88],
        [4.5, 0.66],
        [5.5, 0.5],
        [5.9, 0.26],
        [6.3, 0.5],
        [7, 0.72],
        [8.5, 0.5],
        [10, 0.32],
      ],
      electrons: [
        [1.05, 0],
        [1.2, 0.55],
        [1.4, 0.85],
        [2, 0.86],
        [3, 1],
        [4.5, 0.92],
        [6, 0.8],
        [8, 0.62],
        [10, 0.4],
      ],
    },
    gaps: { electrons: [[5.9, 0.12, 0.86]] },
    hold: 0.9,
  },
  // Roussos & Kollmann 2020; between the planet and its rings: Roussos et al. 2018, Science 362, eaat1962.
  saturn: {
    reach: 7.4,
    knots: {
      ions: [
        [1.02, 0],
        [1.06, 0.62],
        [1.18, 0.56],
        [1.23, 0],
        [SATURN.rings, 0],
        [2.29, 0.5],
        [2.42, 0.78],
        [2.75, 1],
        [3.5, 0.84],
        [4.4, 0.55],
        [4.8, 0.3],
        [SATURN.tethys, 0],
      ],
      electrons: [
        [SATURN.rings, 0],
        [2.34, 0.7],
        [2.5, 1],
        [3, 0.9],
        [4, 0.7],
        [5.5, 0.4],
        [6.9, 0.12],
        [7.3, 0],
      ],
    },
    gaps: {
      ions: [
        [1.12, 0.012, 0.3],
        [SATURN.prometheus, 0.03, 0.1],
        [SATURN.janus, 0.05, 0.08],
        [SATURN.mimas, 0.09, 0.08],
        [SATURN.enceladus, 0.12, 0.1],
      ],
    },
    hold: 0.7,
  },
  // Voyager 2, 1986: Stone et al. 1986, Science 233, 93; Selesnick & Stone 1991, JGR 96, 5651.
  uranus: {
    reach: 13,
    knots: {
      ions: [
        [4.3, 0],
        [4.67, 0.56],
        [6.2, 0.64],
        [9, 0.48],
        [12, 0.24],
        [13, 0],
      ],
      electrons: [
        [4.3, 0],
        [4.67, 0.92],
        [6.3, 1],
        [8.8, 0.84],
        [12, 0.55],
        [13, 0.4],
      ],
    },
    gaps: {
      ions: [
        [5.25, 0.3, 0.35],
        [7.7, 0.4, 0.4],
        [10.8, 0.5, 0.5],
      ],
      electrons: [
        [5.25, 0.3, 0.72],
        [7.7, 0.4, 0.78],
        [10.8, 0.5, 0.82],
      ],
    },
    hold: 0.7,
  },
  // Voyager 2, 1989: Stone et al. 1989, Science 246, 1489; Krimigis et al. 1989, Science 246, 1483.
  neptune: {
    reach: 14.3,
    knots: {
      ions: [
        [1.6, 0],
        [3, 0.2],
        [5.5, 0.44],
        [7, 0.6],
        [10, 0.4],
        [13.5, 0.12],
        [14.3, 0],
      ],
      electrons: [
        [1.4, 0],
        [2.4, 0.3],
        [4, 0.52],
        [5.6, 0.8],
        [7, 1],
        [9, 0.72],
        [12, 0.42],
        [14.3, 0],
      ],
    },
    gaps: {
      ions: [[4.9, 0.3, 0.4]],
      electrons: [[4.9, 0.3, 0.7]],
    },
    hold: 0.7,
  },
};

/** The level at the equator. */
export function levelAt({ knots, gaps }: BeltShape, kind: Kind, l: number): number {
  const list = knots[kind];
  const next = list.findIndex(([at]) => at > l);
  if (next === 0) return 0;
  let level = next < 0 ? list[list.length - 1][1] : 0;
  if (next > 0) {
    const [[from, low], [to, high]] = [list[next - 1], list[next]];
    const part = (l - from) / (to - from);
    level = low + (high - low) * part * part * (3 - 2 * part);
  }
  for (const [at, width, left] of gaps[kind] ?? []) {
    level *= 1 - (1 - left) * Math.exp(-(((l - at) / width) ** 2));
  }
  return level;
}

/** The field along a line, compared with where it crosses the equator. */
export function fieldAlong(latitude: number): number {
  const cos2 = Math.cos(latitude) ** 2;
  return Math.sqrt(4 - 3 * cos2) / cos2 ** 3;
}

/** Table of levels over distance and latitude, as the graphics card reads it. */
export const TABLE = { shells: 256, latitudes: 48, from: 1, highest: 70 * DEG } as const;

/** Levels on a cut through the belts: four bytes for a cell, of which the first is for ions and the second for electrons. */
export class BeltTable {
  readonly bytes = new Uint8Array(TABLE.shells * TABLE.latitudes * 4).fill(255);
  /** Goes up when the levels change. */
  version = 0;
  /** How much lower the level is than at the equator, for both kinds in turn. */
  private readonly lost = new Float32Array(TABLE.shells * TABLE.latitudes * 2);

  /** @param loss how much of the level is lost at a latitude, in radians */
  constructor(
    readonly reach: number,
    loss: (kind: Kind, l: number, latitude: number) => number,
  ) {
    for (let row = 0; row < TABLE.latitudes; row++) {
      const latitude = (TABLE.highest * row) / (TABLE.latitudes - 1);
      for (let column = 0; column < TABLE.shells; column++) {
        const at = (row * TABLE.shells + column) * 2;
        KINDS.forEach((kind, i) => {
          this.lost[at + i] = loss(kind, this.shell(column), latitude);
        });
      }
    }
  }

  /** The distance that a column stands for. */
  private shell(column: number): number {
    return TABLE.from + ((this.reach - TABLE.from) * column) / (TABLE.shells - 1);
  }

  fill(equator: (kind: Kind, l: number) => number): this {
    const { bytes, lost } = this;
    for (let column = 0; column < TABLE.shells; column++) {
      KINDS.forEach((kind, i) => {
        const level = Math.min(1, equator(kind, this.shell(column)));
        for (let row = 0; row < TABLE.latitudes; row++) {
          const cell = row * TABLE.shells + column;
          bytes[cell * 4 + i] = 255 * Math.max(0, level - lost[cell * 2 + i]);
        }
      });
    }
    this.version++;
    return this;
  }
}

/** The table of a planet other than the Earth. It never changes, because nobody could watch for long. */
export function planetTable(id: Exclude<BeltPlanet, 'earth'>): BeltTable {
  const shape = beltShapes[id];
  return new BeltTable(shape.reach, (kind, l, latitude) =>
    // Whatever has to turn back below the clouds is gone.
    l * Math.cos(latitude) ** 2 < 1
      ? 1
      : (shape.hold * Math.log10(fieldAlong(latitude))) / DECADES[kind],
  ).fill((kind, l) => levelAt(shape, kind, l));
}

/** The bar magnet that comes closest to the field of a planet. */
export interface OffsetDipole {
  /** Its middle, in radii from the middle of the planet, on the axes of the field model. */
  center: Vec3;
  /** Axes of the belts, as columns: two across, and the way that a compass needle points at the equator. */
  axes: readonly [Vec3, Vec3, Vec3];
}

/** Where it has to be follows from the first eight numbers of the model: Fraser-Smith 1987, Rev. Geophys. 25, 1. */
export function offsetDipole(harmonics: Harmonics): OffsetDipole {
  const c = harmonics.coefficients;
  const g = (n: number, m: number) => c[slot(n, m)];
  const h = (n: number, m: number) => c[slot(n, m) + 1];
  const [g10, g11, h11] = [g(1, 0), g(1, 1), h(1, 1)];
  const b2 = g10 ** 2 + g11 ** 2 + h11 ** 2;
  const root = Math.sqrt(3);
  const l0 = 2 * g10 * g(2, 0) + root * (g11 * g(2, 1) + h11 * h(2, 1));
  const l1 = -g11 * g(2, 0) + root * (g10 * g(2, 1) + g11 * g(2, 2) + h11 * h(2, 2));
  const l2 = -h11 * g(2, 0) + root * (g10 * h(2, 1) - h11 * g(2, 2) + g11 * h(2, 2));
  const e = (l0 * g10 + l1 * g11 + l2 * h11) / (4 * b2);
  const center = [l1 - g11 * e, l2 - h11 * e, l0 - g10 * e].map((v) => v / (3 * b2)) as Vec3;
  const { pole } = dipoleOf(harmonics);
  const helper: Vec3 = Math.abs(pole[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const y = normalize([0, 0, 0], cross([0, 0, 0], pole, helper));
  return { center, axes: [cross([0, 0, 0], y, pole), y, pole] };
}

/** How long a particle needs for one turn around the planet, and for one swing from pole to pole and back. */
export interface Times {
  /** Minutes. */
  around: number;
  /** Seconds. */
  swing: number;
}

/** Of a swing near the equator: 1.30 - 0.56 sin(angle), for particles that move straight across the field. */
const SHORTEST_SWING = 0.74;
const LIGHT = 299_792.458;
const REST_MEV: Record<Kind, number> = { ions: 938.272, electrons: 0.511 };

/**
 * For particles that keep close to the equator, by their energy in MeV: Walt 1994, Introduction to
 * Geomagnetically Trapped Radiation, chapters 2 and 4. Protons stand for all ions.
 * @param strength field at the surface on the magnetic equator, nT
 * @param radius of the planet, km
 */
export function timesOf(
  kind: Kind,
  energy: number,
  l: number,
  { strength, radius }: { strength: number; radius: number },
): Times {
  const rest = REST_MEV[kind];
  const gamma = 1 + energy / rest;
  const beta2 = 1 - 1 / gamma ** 2;
  // Field times area is in volt seconds, so this is in MeV seconds for one charge.
  const field = strength * 1e-9 * (radius * 1e3) ** 2 * 1e-6;
  const seconds = (4 * Math.PI * field) / (3 * gamma * rest * beta2 * l);
  const swing = ((4 * l * radius) / (LIGHT * Math.sqrt(beta2))) * SHORTEST_SWING;
  return { around: seconds / 60, swing };
}
