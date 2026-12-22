import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { SurfacePoint } from '@/core/orientation/index.ts';
import { chance } from '@/core/physics/solarField.ts';
import { ramp } from '@/core/weather/interpolate.ts';
import { marsSeasonStart, marsYear } from '@/core/weather/marsSeason.ts';
import { type DustSource, type GlobalStorm, globalStorms } from '@/core/weather/marsStorms.ts';

export interface DustCloud extends SurfacePoint {
  /** Degrees from its middle to its edge. */
  radius: number;
  /** Optical depth in the middle. */
  depth: number;
}

export interface RegionalStorm {
  id: 'A' | 'B' | 'C';
  start: number;
  days: number;
}

export interface MarsDust {
  clouds: DustCloud[];
  /** Optical depth of the dust that has spread over the whole planet. */
  veil: number;
  global: GlobalStorm | null;
  regional: RegionalStorm | null;
}

const SOL = 88_775.244 / SECONDS_PER_DAY;
/**
 * Days in which the dust thins to 37%. Curiosity saw it go from 8.0 to 1.7 in 68 sols in 2018
 * (Chen-Chen et al. 2021, Icarus 354, 114021), of which about 1 is there without a storm.
 */
const SETTLING = (68 / Math.log((8 - 1) / (1.71 - 1))) * SOL;
/** Dust thinner than this looks like an ordinary day. */
const FAINTEST = 0.1;
/** Days before the start in which the first dust gathers. */
const LEAD = 8;

const settled = (storm: GlobalStorm, day: number): number =>
  day <= storm.peak ? 1 : Math.exp(-(day - storm.peak) / SETTLING);
/** Days until the dust of a storm is too thin to see. */
const lasts = ({ peak, depth }: GlobalStorm): number =>
  peak + SETTLING * Math.log(depth / FAINTEST);

/** The global storm on a date, if there is one on record. */
export function globalStormAt(tdb: number): GlobalStorm | null {
  // The second storm of 1977 began in the dust of the first.
  const active = globalStorms.filter(
    (storm) => tdb >= storm.start - LEAD && tdb < storm.start + lasts(storm),
  );
  return active.at(-1) ?? null;
}

function globalDust(storm: GlobalStorm, tdb: number): Pick<MarsDust, 'clouds' | 'veil'> {
  const day = tdb - storm.start;
  const left = settled(storm, day);
  const everywhere = ramp(storm.encircled - 9, storm.encircled + 4, day);
  const clouds = storm.sources.flatMap(({ lat, lon, day: begins, reach, growth, share }) => {
    const age = day - begins;
    if (age <= 0) return [];
    // Single clouds dissolve in the dust around them.
    const depth = storm.depth * share * left * ramp(0, 2.5, age) * (1 - 0.75 * everywhere);
    return depth < FAINTEST ? [] : [{ lat, lon, radius: spread(reach, growth, age), depth }];
  });
  return { clouds, veil: 0.8 * storm.depth * everywhere * left };
}

/** Radius in degrees after `age` days. */
const spread = (reach: number, growth: number, age: number): number =>
  reach * (0.2 + 0.8 * ramp(-growth, growth, age) ** 1.5);

/** Longitudes of the tracks on which storms cross the equator: Acidalia, Utopia and Arcadia. */
const TRACKS = [-25, -25, -25, 117, -176] as const;

/** The storms of an ordinary Mars year. When and where each one begins is made up. */
const REGIONAL = {
  A: { from: 205, to: 222, days: 28, depth: 2.2 },
  B: { from: 250, to: 256, days: 45, depth: 1.1 },
  C: { from: 305, to: 316, days: 15, depth: 1.6 },
} as const;

/** Storms that cover a region, the same in every ordinary year (Kass et al. 2016, GRL 43, 6111). */
export function regionalStorms(year: number): RegionalStorm[] {
  return (['A', 'B', 'C'] as const).map((id, i) => {
    const { from, to, days } = REGIONAL[id];
    return { id, days, start: marsSeasonStart(year, from + (to - from) * chance(year, i + 2)) };
  });
}

function sourcesOf({ id, start }: RegionalStorm): DustSource[] {
  if (id === 'B') {
    // All around the shrinking southern polar cap.
    return [-150, -60, 30, 120].map((lon, i) => ({
      ...{ lat: -76, lon, reach: 20, share: 1 },
      ...{ day: 3 * i, growth: 10 },
    }));
  }
  const track = TRACKS[Math.floor(chance(Math.round(start), 9) * TRACKS.length)];
  const size = id === 'A' ? 1 : 0.8;
  const stop = (day: number, lat: number, east: number, reach: number, share: number) => ({
    ...{ day, lat, lon: track + east, share },
    ...{ reach: reach * size, growth: 4 },
  });
  return [
    stop(0, 45, 0, 11, 0.7),
    stop(2, 22, -6, 11, 0.7),
    stop(4, 0, -4, 13, 0.8),
    stop(6, -22, 4, 22, 1),
    stop(8, -32, 30, 24, 0.9),
    stop(10, -28, 58, 22, 0.7),
  ];
}

function regionalDust(storm: RegionalStorm, tdb: number): DustCloud[] {
  const day = tdb - storm.start;
  const rest = 1 - ramp(0.4 * storm.days, storm.days, day);
  return sourcesOf(storm).flatMap(({ lat, lon, day: begins, reach, growth, share }) => {
    const age = day - begins;
    // North of the equator the dust only passes through.
    const passing = lat > 5 ? 1 - ramp(4, 9, age) : 1;
    const depth = REGIONAL[storm.id].depth * share * rest * passing * ramp(0, 2, age);
    return depth < FAINTEST ? [] : [{ lat, lon, radius: spread(reach, growth, age), depth }];
  });
}

/** The dust in the air of Mars, over what is there on a clear day. */
export function marsDustAt(tdb: number): MarsDust {
  const global = globalStormAt(tdb);
  if (global) return { ...globalDust(global, tdb), global, regional: null };
  const regional = regionalStorms(marsYear(tdb)).find(
    ({ start, days }) => tdb >= start && tdb < start + days,
  );
  const clouds = regional ? regionalDust(regional, tdb) : [];
  return { clouds, veil: 0, global: null, regional: regional ?? null };
}

/** Most clouds at once, for the shader. */
export const MOST_DUST_CLOUDS = 12;
