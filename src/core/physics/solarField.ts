import { AU_KM, DAYS_PER_JULIAN_YEAR, DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import {
  type FieldLine,
  fieldLine,
  type FieldFunction,
  type Harmonics,
  slot,
  windField,
} from '@/core/physics/magneticField.ts';
import { evenly } from '@/core/physics/planetFields.ts';

/** Decimal years. */
interface Cycle {
  /** Quietest time before the poles of this cycle swap. */
  minimum: number;
  /** When the field at the north and the south pole changed sides. */
  north: number;
  south: number;
  /** Field at the poles at the quiet time after that, gauss, positive outwards. */
  after?: readonly [north: number, south: number];
}

/**
 * Swaps of the poles in cycles 21 to 24: Pishkalo 2019, arXiv 1909.00055. Cycle 25: Li et al. 2026,
 * arXiv 2606.15259. Fields at the poles in the quiet years: Wilcox Solar Observatory, listed by Wang
 * et al. 2025, arXiv 2512.17359. Quiet times: SILSO, Royal Observatory of Belgium.
 */
const MEASURED: readonly Cycle[] = [
  { minimum: 1976.2, north: 1981.0, south: 1981.6, after: [-6.3, 7.81] },
  { minimum: 1986.7, north: 1990.7, south: 1991.8, after: [5.53, -4.69] },
  { minimum: 1996.6, north: 2001.2, south: 2001.9, after: [-2.83, 3.12] },
  { minimum: 2008.9, north: 2014.4, south: 2015.3, after: [4.05, -2.95] },
  { minimum: 2019.9, north: 2024.9, south: 2024.8 },
];

/**
 * Before that nobody measured the poles, but they swap when the Sun has the most spots. Quietest and
 * most active times of cycles 5 to 20, SILSO.
 */
const SPOTS: readonly (readonly [minimum: number, maximum: number])[] = [
  ...([
    [1798.3, 1805.1],
    [1810.5, 1816.4],
    [1823.4, 1829.9],
    [1833.9, 1837.2],
  ] as const),
  ...([
    [1843.5, 1848.1],
    [1855.9, 1860.1],
    [1867.2, 1870.6],
    [1878.9, 1883.9],
  ] as const),
  ...([
    [1890.2, 1894.0],
    [1902.0, 1906.1],
    [1913.5, 1917.6],
    [1923.6, 1928.3],
  ] as const),
  ...([
    [1933.7, 1937.3],
    [1944.1, 1947.4],
    [1954.3, 1958.2],
    [1964.8, 1968.9],
  ] as const),
];

/** Average length of a cycle, years. Later cycles are assumed to follow it. */
const CYCLE_YEARS = 11;
/** Average of the measured fields at the poles in quiet years, gauss. */
const USUAL_POLE = 4.7;

const cycles: readonly Cycle[] = [
  ...SPOTS.map(([minimum, maximum]) => ({ minimum, north: maximum, south: maximum })),
  ...MEASURED,
  ...Array.from({ length: 17 }, (_, i) => {
    const swap = 2024.8 + CYCLE_YEARS * (i + 1);
    return { minimum: swap - 5, north: swap, south: swap };
  }),
];

export type SolarRecord = 'measured' | 'inferred' | 'assumed';

export interface SolarState {
  /** Field at the poles, gauss, positive outwards. */
  north: number;
  south: number;
  /** From 0 in a quiet year to 1 when the Sun has the most spots. */
  activity: number;
  /** Tilt of the sheet between the two halves of the field, degrees. */
  tilt: number;
  record: SolarRecord;
}

const yearOf = (tdb: number): number => 2000 + tdb / DAYS_PER_JULIAN_YEAR;

/**
 * The sheet's tilt in quiet and in active years, degrees: averages of the Wilcox Solar Observatory's
 * values for 1976 to 2012, listed by El-Borie et al. 2017, arXiv 1708.05656.
 */
const TILT = { quiet: 10.2, active: 74.9 };

/** After this swap the field at the north pole pointed outwards; every other swap undoes that. */
const NORTH_OUT = cycles.findIndex(({ north }) => north === 1990.7);

/** Between these years the strength at the poles is on record. */
const FIRST_KNOWN = 1981.6;
const LAST_KNOWN = 2024.9;

/** What the large-scale field of the Sun is like on a date. */
export function solarState(tdb: number): SolarState {
  const year = Math.min(2200, Math.max(1806, yearOf(tdb)));
  const pole = (side: 'north' | 'south'): number => {
    const next = cycles.findIndex((cycle) => cycle[side] > year);
    const last = cycles[next - 1];
    const quiet = cycles[next].minimum;
    const outwards = (next - 1 - NORTH_OUT) % 2 === 0 ? 1 : -1;
    const usual = USUAL_POLE * outwards * (side === 'north' ? 1 : -1);
    const strongest = last.after?.[side === 'north' ? 0 : 1] ?? usual;
    const part =
      year < quiet
        ? (year - last[side]) / (quiet - last[side])
        : (cycles[next][side] - year) / (cycles[next][side] - quiet);
    // The caps fill up slowly after a swap.
    return strongest * Math.sin((TAU / 4) * part) ** 2;
  };
  const busiest = ({ north, south }: Cycle) => (north + south) / 2;
  const next = cycles.findIndex((cycle) => busiest(cycle) > year);
  const quiet = cycles[next].minimum;
  const other = busiest(cycles[year < quiet ? next - 1 : next]);
  const activity = 0.5 - 0.5 * Math.cos((TAU / 2) * ((year - quiet) / (other - quiet)));
  return {
    north: pole('north'),
    south: pole('south'),
    activity,
    tilt: TILT.quiet + (TILT.active - TILT.quiet) * activity,
    record: year >= FIRST_KNOWN ? (year < LAST_KNOWN ? 'measured' : 'assumed') : 'inferred',
  };
}

export interface PoleSwap {
  /** When both poles had changed sides, decimal year. */
  year: number;
  /** Worked out from sunspots or from the average cycle, not observed. */
  assumed: boolean;
}

/** The last time the poles swapped before a date, and the next one. */
export function poleSwaps(tdb: number): { last: PoleSwap; next: PoleSwap } {
  const year = Math.min(2200, Math.max(1806, yearOf(tdb)));
  const done = ({ north, south }: Cycle) => Math.max(north, south);
  const next = cycles.findIndex((cycle) => done(cycle) > year);
  const swap = (cycle: Cycle): PoleSwap => ({
    year: done(cycle),
    assumed: !MEASURED.includes(cycle),
  });
  return { last: swap(cycles[next - 1]), next: swap(cycles[next]) };
}

/**
 * From this distance on the solar wind pulls the field straight out, solar radii: Hoeksema et al.
 * 1983, JGR 88, 9910.
 */
export const SOURCE_SURFACE = 2.5;
const DEGREE = 9;

/** Legendre polynomials P0 to P(degree) at x, which are the patterns of order 0. */
function legendre(x: number, degree: number): number[] {
  const p = [1, x];
  for (let n = 2; n <= degree; n++) {
    p[n] = ((2 * n - 1) * x * p[n - 1] - (n - 1) * p[n - 2]) / n;
  }
  return p;
}

/**
 * Share of every pattern in a polar cap whose field falls off as the 8th power of the cosine from
 * the pole: Svalgaard, Duvall & Scherrer 1978, Solar Physics 58, 225.
 */
const NORTH_CAP = (() => {
  const steps = 400;
  const shares = Array<number>(DEGREE + 1).fill(0);
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) / steps;
    legendre(x, DEGREE).forEach((value, n) => {
      shares[n] += ((2 * n + 1) / 2) * x ** 8 * value * (1 / steps);
    });
  }
  return shares;
})();

/** Different numbers from 0 to 1 for every pair. */
export function chance(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43_758.5453;
  return value - Math.floor(value);
}

/** Spot groups at the busiest time, and how long the made-up pattern of them stays, years. */
const MOST_GROUPS = 9;
export const GROUPS_LAST = 0.25;

/** Adds a round patch of field to the patterns. Its centre is a unit vector. */
function addPatch(out: number[], [x, y, z]: Readonly<Vec3>, amount: number): void {
  // The value of every pattern at the centre is what it takes to make a patch there.
  const flat = Math.hypot(x, y) || 1;
  const size = DEGREE + 1;
  const p = new Float64Array(size * size);
  p[0] = 1;
  for (let n = 1; n <= DEGREE; n++) {
    // Smooth, so that no ripples run around the Sun.
    const weight = amount * (2 * n + 1) * Math.exp(-n * (n + 1) * 0.012);
    for (let m = 0; m <= n; m++) {
      const at = n * size + m;
      if (m === n)
        p[at] = (n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n))) * flat * p[at - size - 1];
      else {
        const root = Math.sqrt(n * n - m * m);
        p[at] = ((2 * n - 1) * z * p[at - size]) / root;
        if (n - 1 > m) p[at] -= (Math.sqrt((n - 1) ** 2 - m * m) * p[at - 2 * size]) / root;
      }
      const angle = m * Math.atan2(y, x);
      out[slot(n, m)] += weight * p[at] * Math.cos(angle);
      out[slot(n, m) + 1] += weight * p[at] * Math.sin(angle);
    }
  }
}

export interface SpotGroup {
  /** On the axes of the Sun, radians. */
  latitude: number;
  longitude: number;
  /** 1 in the north and -1 in the south. */
  side: 1 | -1;
  strength: number;
}

/** Groups of spots on a date: their number and latitudes follow the cycle, their places are made up. */
export function spotGroups(tdb: number): SpotGroup[] {
  const period = Math.floor(yearOf(tdb) / GROUPS_LAST);
  return Array.from({ length: Math.round(MOST_GROUPS * solarState(tdb).activity) }, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    return {
      side,
      latitude: side * (8 + 24 * chance(period, i)) * DEG,
      longitude: TAU * chance(i + 0.5, period),
      strength: 0.5 + chance(i, period + 0.3),
    };
  });
}

/**
 * The radial field on the Sun's surface in gauss: both polar caps as measured, and groups of spots,
 * whose number and latitudes follow the cycle while their places are made up.
 */
export function solarHarmonics(tdb: number): Harmonics {
  const { north, south } = solarState(tdb);
  const coefficients = Array<number>(slot(DEGREE, DEGREE) + 2).fill(0);
  for (let n = 1; n <= DEGREE; n++) {
    coefficients[slot(n, 0)] = NORTH_CAP[n] * (north + south * (-1) ** n);
  }
  const next = cycles.findIndex((cycle) => cycle.minimum > yearOf(tdb));
  const outwards = (next - 1 - NORTH_OUT) % 2 === 0 ? 1 : -1;
  for (const { side, latitude, longitude, strength } of spotGroups(tdb)) {
    // Hale's law: the leading spots of the north have one sign, those of the south the other.
    // Joy's law: the leading ones sit a little closer to the equator.
    for (const end of [1, -1]) {
      const lat = latitude - side * end * 3 * DEG;
      const lon = longitude + end * 8 * DEG;
      const centre: Vec3 = [
        Math.cos(lat) * Math.cos(lon),
        Math.cos(lat) * Math.sin(lon),
        Math.sin(lat),
      ];
      addPatch(coefficients, centre, 0.16 * end * side * outwards * strength);
    }
  }
  return { degree: DEGREE, coefficients };
}

export const solarFieldOf = (harmonics: Harmonics): FieldFunction =>
  windField(harmonics, SOURCE_SURFACE);

/** How far out the lines near the Sun are drawn, solar radii. */
export const SOLAR_REACH = 7;
/**
 * Heights where lines are picked up, solar radii, and how many. From the surface alone nearly all
 * would be low loops, and the few large ones that shape the corona would be missing.
 */
const PICKED_UP = [
  [SOURCE_SURFACE, 56],
  [1.7, 48],
  [1.25, 80],
  [1, 90],
] as const;

/** Loops and streamers around the Sun, from places spread evenly over it. */
export function* solarLines(harmonics: Harmonics): Generator<FieldLine, void, void> {
  const field = solarFieldOf(harmonics);
  for (const [height, count] of PICKED_UP) {
    for (let i = 0; i < count; i++) {
      const start = evenly(i, count).map((value) => value * height) as Vec3;
      yield fieldLine(field, start, { reach: SOLAR_REACH, step: 0.06 });
    }
  }
}

/** Speed that shapes the spiral, km/s: the ordinary solar wind. */
const WIND_SPEED = 400;
/** The Sun turns once in 25.38 days against the stars: Carrington's period, IAU. */
const TURN_DAYS = 25.38;

/** Angle by which a line has fallen behind the Sun's rotation at a distance, radians: Parker 1958. */
export const spiralTurn = (au: number): number =>
  (TAU * au * AU_KM) / (WIND_SPEED * SECONDS_PER_DAY * TURN_DAYS);

/**
 * Latitude in radians of the sheet that divides the two halves of the field, where it leaves the
 * Sun: a tilted circle, as in Jokipii & Thomas 1981, ApJ 243, 1115.
 */
export const sheetLatitude = (tilt: number, longitude: number): number =>
  Math.atan(Math.tan(tilt * DEG) * Math.sin(longitude));
