import { TAU } from '@/core/constants.ts';
import { type Activity, ElectronBelt, fluxAt } from '@/core/physics/radialDiffusion.ts';
import { BeltTable, DECADES, type Kind } from '@/core/physics/radiationBelts.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/** What tools/radiation wrote: logarithms of the flux, per cm2 and s, in bytes. */
export interface BeltIndex {
  stepsPerDecade: number;
  /** Distances of the first and the last column, and latitudes of the rows in degrees. */
  shells: [number, number];
  latitudes: [number, number];
  anomaly: { heightKm: number; date: string };
  parts: {
    name: 'protons' | 'electrons' | 'anomaly';
    offset: number;
    columns: number;
    rows: number;
  }[];
}

/** What is drawn ends here, Earth radii. */
export const EARTH_REACH = 8;
/** Logarithm of the flux at level 0: protons above 10 MeV, electrons above 1 MeV, per cm2 and s. */
const FLOOR: Record<Kind, number> = { ions: 1.7, electrons: 3.7 };
/**
 * Turns the electrons of the storm model, per keV and steradian, into those of AE-8 above 1 MeV. Chosen so
 * that both agree at 5 radii in the mean over 2001 to 2011, see tests/radiation.test.ts.
 */
export const TO_AE8 = 2.8e4;
/** The storm model ends here. */
const MODEL_END = 6.9;

/** A belt that came with one storm and went away again. */
interface PassingBelt {
  storm: string;
  kind: Kind;
  /** Middle and half width, Earth radii. */
  at: number;
  width: number;
  /** Logarithm of its largest flux. An estimate. */
  peak: number;
  /** When it had which share of that, and days in which it fades by a factor e after the last date. */
  course: readonly (readonly [tdb: number, share: number])[];
  fades: number;
}

export const STORM_2003 = calendarToTdb(2003, 10, 29);
export const STORM_2012 = calendarToTdb(2012, 9, 2);
export const STORM_2024 = calendarToTdb(2024, 5, 10, 17);

const passingBelts: readonly PassingBelt[] = [
  // Baker et al. 2004, Nature 432, 878: the gap filled up from 31 October 2003 on, for about two weeks.
  {
    storm: 'October 2003',
    ...{ kind: 'electrons', at: 2.6, width: 0.3, peak: 6.2, fades: 9 },
    course: [
      [STORM_2003 + 1.5, 0],
      [STORM_2003 + 3, 1],
      [STORM_2003 + 16, 0.6],
    ],
  },
  // Baker et al. 2013, Science 340, 186: a ring between 3.0 and 3.5 radii until a shock on 1 October 2012.
  {
    storm: 'September 2012',
    ...{ kind: 'electrons', at: 3.25, width: 0.2, peak: 5.9, fades: 0.3 },
    course: [
      [STORM_2012, 0],
      [STORM_2012 + 1.5, 1],
      [calendarToTdb(2012, 10, 1), 0.6],
    ],
  },
  // Li et al. 2025, JGR Space Physics: electrons between 2.5 and 3.5 radii for three months, protons at 2.
  {
    storm: 'May 2024',
    ...{ kind: 'electrons', at: 3, width: 0.34, peak: 6.3, fades: 2 },
    course: [
      [STORM_2024 + 0.5, 0],
      [STORM_2024 + 10, 1],
      [calendarToTdb(2024, 6, 28), 0.5],
      [calendarToTdb(2024, 6, 30), 0.2],
      [calendarToTdb(2024, 8, 12), 0.1],
    ],
  },
  {
    storm: 'May 2024',
    ...{ kind: 'ions', at: 2.05, width: 0.16, peak: 5.6, fades: 365 },
    course: [
      [STORM_2024 + 0.2, 0],
      [STORM_2024 + 2, 1],
    ],
  },
];

/** The belt of a single storm, if it can be told apart on a date. */
export function passingBeltOn(tdb: number): { at: number; since: string } | null {
  const belt = passingBelts.find((one) => one.kind === 'electrons' && shareOf(one, tdb) > 0.12);
  return belt ? { at: belt.at, since: belt.storm } : null;
}

/** Share of its peak that a passing belt has on a date. */
export function shareOf(
  { course, fades }: Pick<PassingBelt, 'course' | 'fades'>,
  tdb: number,
): number {
  const next = course.findIndex(([date]) => date > tdb);
  if (next === 0) return 0;
  const [from, before] = course[next < 0 ? course.length - 1 : next - 1];
  if (next < 0) return before * Math.exp(-(tdb - from) / fades);
  const [to, after] = course[next];
  return before + (after - before) * ((tdb - from) / (to - from));
}

/** The belts of the Earth on a date: the usual ones from AE-8 and AP-8, and electrons that follow the storms. */
export class EarthBelts {
  readonly table: BeltTable;
  private readonly electrons: ElectronBelt;
  private made = Number.NaN;

  constructor(
    private readonly index: BeltIndex,
    private readonly bytes: Uint8Array,
    activity: Activity,
  ) {
    this.electrons = new ElectronBelt(activity);
    this.table = new BeltTable(
      EARTH_REACH,
      (kind, l, latitude) =>
        (this.usual(kind, l) - this.usual(kind, l, (latitude * 360) / TAU)) / DECADES[kind],
    );
  }

  /** Logarithm of the flux in the models of NASA, per cm2 and s; 0 where there is next to nothing. */
  usual(kind: Kind, l: number, latitude = 0): number {
    const { index, bytes } = this;
    const name = kind === 'ions' ? 'protons' : 'electrons';
    const { offset, columns, rows } = index.parts.find((part) => part.name === name)!;
    const spot = (value: number, [from, to]: readonly [number, number], count: number) =>
      Math.min(count - 1.001, Math.max(0, ((value - from) / (to - from)) * (count - 1)));
    const [x, y] = [spot(l, index.shells, columns), spot(latitude, index.latitudes, rows)];
    const [column, row] = [Math.floor(x), Math.floor(y)];
    const read = (i: number, j: number) => bytes[offset + (row + j) * columns + column + i];
    const [u, v] = [x - column, y - row];
    const low = read(0, 0) * (1 - u) + read(1, 0) * u;
    const high = read(0, 1) * (1 - u) + read(1, 1) * u;
    return (low * (1 - v) + high * v) / index.stepsPerDecade;
  }

  /** Logarithm of the flux at the equator within a few hours of the last call of `moveTo`. */
  fluxOn(tdb: number, kind: Kind, l: number): number {
    let flux: number;
    if (kind === 'ions') flux = 10 ** this.usual('ions', l);
    else {
      const inside = Math.min(l, MODEL_END);
      flux = TO_AE8 * fluxAt(inside, this.electrons.at(inside, tdb));
      if (l > inside) flux *= 10 ** (this.usual('electrons', l) - this.usual('electrons', inside));
    }
    for (const belt of passingBelts) {
      if (belt.kind !== kind) continue;
      flux += shareOf(belt, tdb) * 10 ** (belt.peak - ((l - belt.at) / belt.width) ** 2);
    }
    return Math.log10(Math.max(1, flux));
  }

  /** Brings the belts to a date. The levels are worked out again for every hour. */
  moveTo(tdb: number): void {
    const hour = Math.floor(tdb * 24);
    if (hour === this.made) return;
    this.made = hour;
    this.electrons.moveTo(tdb);
    this.table.fill((kind, l) => (this.fluxOn(tdb, kind, l) - FLOOR[kind]) / DECADES[kind]);
  }

  /** Where most electrons of the outer belt are, Earth radii, and the logarithm of their flux there. */
  outerPeak(tdb: number): { l: number; flux: number } {
    let best = { l: 0, flux: 0 };
    for (let l = 3.6; l <= MODEL_END; l += 0.05) {
      const flux = this.fluxOn(tdb, 'electrons', l);
      if (flux > best.flux) best = { l, flux };
    }
    return best;
  }
}
