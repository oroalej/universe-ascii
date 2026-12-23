import { calendarToTdb } from '@/core/time/index.ts';
import { marsSeasonStart } from '@/core/weather/marsSeason.ts';
import type { SurfacePoint } from '@/core/orientation/index.ts';

/** A place where dust rises and from where it spreads. */
export interface DustSource extends SurfacePoint {
  /** Days after the start of the storm. */
  day: number;
  /** Radius it grows to, degrees, and the days it takes. */
  reach: number;
  growth: number;
  /** Share of the storm's thickest dust. */
  share: number;
}

export interface GlobalStorm {
  id: string;
  title: string;
  /** Where it began, for the lists. */
  place: string;
  start: number;
  /** Days until dust lay all around the planet. */
  encircled: number;
  /** Days until it was thickest. */
  peak: number;
  /** Optical depth of the thickest dust: 1 takes away 63% of the direct sunlight, 9 nearly all. */
  depth: number;
  /** How that number is known. */
  depthFrom: string;
  /** Whether its way over the planet was followed, or is drawn after the storms that were. */
  followed: boolean;
  /** Where to look from. */
  view: SurfacePoint;
  sources: readonly DustSource[];
}

/** Regions of Mars, planetocentric and east positive: IAU Gazetteer of Planetary Nomenclature. */
const PLACE = {
  acidalia: { lat: 31.7, lon: -18 },
  chryse: { lat: 28, lon: -40 },
  noachis: { lat: -45, lon: 10 },
  hellespontus: { lat: -44, lon: 43 },
  hellas: { lat: -42, lon: 70 },
  hesperia: { lat: -21, lon: 110 },
  daedalia: { lat: -22, lon: -128 },
  solis: { lat: -26, lon: -90 },
  thaumasia: { lat: -22, lon: -65 },
  meridiani: { lat: -2, lon: -5 },
} as const satisfies Record<string, SurfacePoint>;

const source = (
  { lat, lon }: SurfacePoint,
  day: number,
  reach: number,
  growth: number,
  share = 1,
): DustSource => ({ lat, lon, day, reach, growth, share });

/**
 * Area of the storm of 2018 in millions of km², by days since it was first seen, up to about nine.
 * Fit of Sánchez-Lavega et al. 2019, GRL 46, 6101.
 */
export const area2018 = (days: number): number => (2.3 - 0.42 * days + 3.09 * days ** 2) / 10;

/** From where the dust reached places all around Mars, after the two storms that were followed. */
function eastward(from: SurfacePoint): DustSource[] {
  const along = (lat: number, degrees: number): SurfacePoint => ({
    lat,
    lon: ((((from.lon + degrees + 180) % 360) + 360) % 360) - 180,
  });
  return [
    source(from, 0, 34, 7),
    source(along(-32, 32), 3, 30, 6, 0.9),
    source(along(-20, 70), 5, 32, 6, 0.8),
    source(along(-15, 110), 7, 34, 6, 0.75),
    source(along(-25, 160), 8, 34, 7, 0.9),
    source(along(-10, 205), 10, 34, 6, 0.7),
    source(along(-22, 250), 11, 34, 6, 0.8),
    source(along(-15, 305), 12, 36, 6, 0.8),
  ];
}

const FOLLOWED_2001: readonly DustSource[] = [
  // Day 0 is 26 June: dust breaks out of Hellas, which had been filling for days.
  source(PLACE.hellas, -4, 24, 5),
  source({ lat: -35, lon: 95 }, 0, 26, 4),
  source(PLACE.hesperia, 2, 30, 4),
  source({ lat: 5, lon: 75 }, 3, 24, 5, 0.7),
  source({ lat: -15, lon: 145 }, 4, 32, 4, 0.8),
  source({ lat: -10, lon: -175 }, 6, 32, 5, 0.8),
  // A second place of its own, from where the dust went on over Solis Planum to the east.
  source(PLACE.daedalia, 7, 32, 4),
  source(PLACE.solis, 8, 32, 4),
  source({ lat: -18, lon: -45 }, 10, 34, 5, 0.8),
  source({ lat: -20, lon: 5 }, 13, 36, 5, 0.8),
];

const FOLLOWED_2018: readonly DustSource[] = [
  // The branches that grew to the south and west from 2 to 5 June.
  source(PLACE.acidalia, 0, 26, 9),
  source({ lat: 12, lon: -32 }, 3, 26, 5),
  source({ lat: -15, lon: -25 }, 5, 28, 4),
  source({ lat: -52, lon: 0 }, 7, 24, 4, 0.9),
  // West of Hellas on 6 June, and then east at 40 m/s to Curiosity, where it got dark by the 10th.
  source({ lat: -42, lon: 58 }, 7, 28, 5, 0.9),
  source({ lat: -8, lon: 45 }, 9, 32, 4, 0.8),
  source({ lat: -8, lon: 100 }, 10, 34, 4, 0.8),
  source({ lat: -6, lon: 137 }, 11, 32, 5, 0.9),
  // New dust on the other side from 10 to 19 June, and over Tharsis on the 18th.
  source({ lat: -25, lon: -105 }, 12, 32, 8),
  source({ lat: 8, lon: -145 }, 17, 36, 8, 0.8),
];

const FOLLOWED_2007: readonly DustSource[] = [
  source(PLACE.chryse, -7, 16, 4, 0.7),
  source(PLACE.meridiani, -3, 20, 5, 0.7),
  source(PLACE.noachis, 0, 38, 9),
  source({ lat: -40, lon: 55 }, 5, 34, 5),
  ...eastward({ lat: -30, lon: 45 }).slice(2),
];

const ESTIMATED = 'an estimate';

/** Every storm since 1956 that is known to have covered Mars, oldest first. */
export const globalStorms: readonly GlobalStorm[] = [
  {
    id: 'mars-storm-1956',
    title: '1956',
    place: 'Hellespontus',
    start: marsSeasonStart(1, 249),
    from: PLACE.hellespontus,
  },
  {
    id: 'mars-storm-1971',
    title: '1971, as Mariner 9 arrived',
    place: 'Noachis and Hellespontus',
    start: calendarToTdb(1971, 9, 22),
    from: { lat: -45, lon: 30 },
  },
  {
    id: 'mars-storm-1973',
    title: '1973',
    place: 'Solis Planum',
    start: marsSeasonStart(10, 300),
    from: PLACE.solis,
  },
  {
    id: 'mars-storm-1977a',
    title: '1977, the first of two',
    place: 'Thaumasia',
    start: marsSeasonStart(12, 204),
    from: PLACE.thaumasia,
    depth: 3,
    depthFrom: 'measured by Viking 1 on the ground',
  },
  {
    id: 'mars-storm-1977b',
    title: '1977, the second',
    place: 'an unknown place',
    start: marsSeasonStart(12, 275),
    from: PLACE.noachis,
    depth: 6,
    depthFrom: 'measured by Viking 1 on the ground',
  },
  {
    id: 'mars-storm-1982',
    title: '1982',
    place: 'an unknown place',
    start: marsSeasonStart(15, 208),
    from: PLACE.noachis,
  },
  {
    id: 'mars-storm-2001',
    title: '2001',
    place: 'Hellas',
    start: calendarToTdb(2001, 6, 26),
    from: PLACE.hellas,
    sources: FOLLOWED_2001,
    encircled: 15,
    peak: 37,
  },
  {
    id: 'mars-storm-2007',
    title: '2007',
    place: 'Noachis',
    start: marsSeasonStart(28, 262),
    from: PLACE.noachis,
    sources: FOLLOWED_2007,
    encircled: 14,
    peak: 21,
    depth: 5.3,
    depthFrom: 'an estimate made with the rover Opportunity',
  },
  {
    id: 'mars-storm-2018',
    title: '2018, the end of Opportunity',
    place: 'Acidalia',
    start: calendarToTdb(2018, 5, 30, 7, 25),
    from: { lat: 5, lon: -8 },
    sources: FOLLOWED_2018,
    encircled: 28,
    peak: 22,
    depth: 9,
    depthFrom: 'measured by the rover Curiosity',
  },
].map(({ from, sources, ...storm }) => ({
  encircled: 16,
  peak: 24,
  depth: 5,
  depthFrom: ESTIMATED,
  followed: sources !== undefined,
  view: { lat: from.lat / 2, lon: from.lon },
  sources: sources ?? eastward(from),
  ...storm,
}));

export const globalStormById = (id: string): GlobalStorm | undefined =>
  globalStorms.find((storm) => storm.id === id);
