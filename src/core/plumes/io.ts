import { chance } from '@/core/physics/solarField.ts';
import hotSpotTable from '@/core/plumes/hotSpots.json';
import { calendarToTdb } from '@/core/time/index.ts';

/** Ground on Io that glows with heat. */
export interface HotSpot {
  name: string;
  /** Degrees; longitude east. */
  lat: number;
  lon: number;
  /** Nights out of 271 on which telescopes saw it. */
  nights: number;
  /** Average brightness on those nights, GW/µm/sr near 3.8 µm. Null where none was read. */
  power: number | null;
}

const east = (west: number): number => (west > 180 ? 360 - west : -west);

/**
 * All 75 places that the Keck and Gemini telescopes saw glowing from 2013 to 2018: de Kleer et al. 2019,
 * AJ 158, 29, arXiv 1906.05426, table 1. Nine were only seen near 4.7 µm, and five have no value here.
 */
export const hotSpots: readonly HotSpot[] = (
  hotSpotTable as [string, number, number, number, number | null][]
).map(([name, lat, west, nights, power]) => ({ name, lat, lon: east(west), nights, power }));

/** Seen this often or more, a place is taken to glow all the time. The limit is an estimate. */
const ALWAYS_NIGHTS = 15;
const DAY_LONG = 30;

/**
 * How brightly a hot spot is drawn, 0 to 1. The brightest gives 500 times as much light as the
 * faintest, so this counts in powers of ten. Places that were rarely seen flare up now and then, on
 * made-up dates.
 */
export function hotSpotLight({ nights, power }: HotSpot, index: number, tdb: number): number {
  const light = 0.3 + 0.25 * Math.log10(Math.max(1, power ?? 1));
  if (index === LOKI) return light * (0.6 + 0.7 * lokiLight(tdb));
  if (nights >= ALWAYS_NIGHTS) return light;
  const turn = Math.floor(tdb / DAY_LONG + chance(index, 2.7));
  return chance(turn, index + 0.4) < nights / ALWAYS_NIGHTS ? light : 0.12;
}

const LOKI = hotSpots.findIndex(({ name }) => name === 'Loki Patera');
export const lokiPatera = hotSpots[LOKI];

/**
 * The lava lake Loki Patera, 200 km wide, gets a new crust from one side to the other, again and
 * again. Watched by Juno through one such round, power near 4.8 µm in GW by days since it began:
 * arXiv 2410.10686. On the first two the camera was blinded, so it was at least as bright.
 */
const LOKI_ROUND = { start: calendarToTdb(2022, 12, 15), days: 481 };
const LOKI_POWER = [
  [0, 26],
  [25, 135],
  [152, 135],
  [304, 41],
  [380, 29],
  [481, 26],
] as const;

/**
 * Brightness of Loki Patera, 0 to 1. Rounds took 540 days before 2001 and 480 to 490 since 2013, with a
 * break in between, so this is only a guess for dates other than 2022 to 2024.
 */
export function lokiLight(tdb: number): number {
  const rounds = (tdb - LOKI_ROUND.start) / LOKI_ROUND.days;
  const day = (rounds - Math.floor(rounds)) * LOKI_ROUND.days;
  const next = LOKI_POWER.findIndex(([at]) => at > day);
  const [[from, low], [to, high]] = [LOKI_POWER[next - 1], LOKI_POWER[next]];
  return (low + ((high - low) * (day - from)) / (to - from)) / 135;
}

type Visit = 'voyager1' | 'voyager2' | 'galileo' | 'newHorizons';

export interface Plume {
  id: string;
  name: string;
  /** Degrees; longitude east. */
  lat: number;
  lon: number;
  /** Lowest and highest value that was measured, or what is usual for its kind, km. */
  height: readonly [number, number];
  /** How far from the vent its fallout reaches, km. Null where it was not found. */
  reach: number | null;
  /** Giants are blown out with sulphur gas from the lava itself. The others are frost that lava boils. */
  giant?: true;
  /** During which visits it was seen. */
  seen: readonly Visit[];
}

/** For plumes without a height of their own, km: McEwen et al. 1998. */
const USUAL = [50, 100] as const;

/**
 * Plumes that spacecraft saw. Heights: McEwen et al. 1998, Icarus 135, 181, table VI, unless noted.
 * Reach: rings of fallout measured by Geissler et al. 2004, Icarus 169, 29. Places: IAU Gazetteer of
 * Planetary Nomenclature, as listed in Wikipedia's "List of volcanic features on Io".
 */
export const plumes: readonly Plume[] = [
  // Galileo and Voyager 1 (Wikipedia, "Pele"): 300 to 426 km high, 1,200 km wide.
  {
    ...{ id: 'pele', name: 'Pele', lat: -18.72, lon: east(255.28), height: [300, 426] },
    ...{ reach: 600, giant: true, seen: ['voyager1', 'galileo'] },
  },
  // New Horizons: 320 to 360 km high and 1,100 km wide (Spencer et al. 2007, Science 318, 240).
  {
    ...{ id: 'tvashtar', name: 'Tvashtar', lat: 62.5, lon: east(122.5), height: [320, 360] },
    ...{ reach: 550, giant: true, seen: ['galileo', 'newHorizons'] },
  },
  // Galileo flew through its dust 500 km up in 2001.
  {
    ...{ id: 'thor', name: 'Thor', lat: 39.15, lon: east(133.13), height: [500, 500] },
    ...{ reach: 298, giant: true, seen: ['galileo'] },
  },
  {
    ...{ id: 'pillan', name: 'Pillan', lat: -12.33, lon: east(243.25), height: [100, 150] },
    ...{ reach: 245, giant: true, seen: ['galileo'] },
  },
  {
    ...{ id: 'prometheus', name: 'Prometheus', lat: -1.52, lon: east(153.93), height: [75, 100] },
    ...{ reach: 155, seen: ['voyager1', 'voyager2', 'galileo', 'newHorizons'] },
  },
  {
    ...{ id: 'loki-west', name: 'Loki', lat: 19, lon: east(305), height: [150, 400] },
    ...{ reach: null, seen: ['voyager1', 'voyager2'] },
  },
  {
    ...{ id: 'loki-east', name: 'Loki East', lat: 17, lon: east(301), height: [20, 150] },
    ...{ reach: null, seen: ['voyager1', 'voyager2'] },
  },
  {
    ...{ id: 'amirani', name: 'Amirani', lat: 24.47, lon: east(114.68), height: USUAL },
    ...{ reach: 178, seen: ['voyager1', 'voyager2', 'galileo'] },
  },
  {
    ...{ id: 'maui', name: 'Maui', lat: 19.53, lon: east(122.32), height: [50, 150] },
    ...{ reach: null, seen: ['voyager1', 'voyager2'] },
  },
  {
    ...{ id: 'marduk', name: 'Marduk', lat: -29.28, lon: east(209.73), height: USUAL },
    ...{ reach: 230, seen: ['voyager1', 'voyager2', 'galileo'] },
  },
  {
    ...{ id: 'masubi', name: 'Masubi', lat: -49.6, lon: east(56.18), height: [64, 80] },
    ...{ reach: 198, seen: ['voyager1', 'voyager2', 'galileo', 'newHorizons'] },
  },
  // Two plumes stood over the long lava flow in 2007 (Wikipedia, "Masubi").
  {
    ...{ id: 'masubi-north', name: 'North Masubi', lat: -45, lon: east(57), height: [70, 70] },
    ...{ reach: null, seen: ['newHorizons'] },
  },
  {
    ...{ id: 'volund', name: 'Volund', lat: 28.62, lon: east(172.5), height: USUAL },
    ...{ reach: null, seen: ['voyager1', 'voyager2'] },
  },
  {
    ...{ id: 'zamama', name: 'Zamama', lat: 18.43, lon: east(172.58), height: USUAL },
    ...{ reach: 163, seen: ['galileo'] },
  },
  {
    ...{ id: 'culann', name: 'Culann', lat: -20.22, lon: east(160.17), height: [30, 50] },
    ...{ reach: 188, seen: ['galileo'] },
  },
  {
    ...{ id: 'kanehekili', name: 'Kanehekili', lat: -18.22, lon: east(33.62), height: USUAL },
    ...{ reach: 195, seen: ['galileo'] },
  },
  {
    ...{ id: 'ra', name: 'Ra', lat: -8.3, lon: east(325.2), height: USUAL },
    ...{ reach: null, seen: ['galileo'] },
  },
  // The next three: Spencer et al. 2007. The ten smaller plumes of 2007 were 80 km high on average.
  {
    ...{ id: 'zal', name: 'Zal', lat: 40.25, lon: east(74.5), height: [80, 80] },
    ...{ reach: 170, seen: ['newHorizons'] },
  },
  {
    ...{ id: 'kurdalagon', name: 'Kurdalagon', lat: -49.3, lon: east(216.7), height: [80, 80] },
    ...{ reach: null, seen: ['newHorizons'] },
  },
  {
    ...{ id: 'north-lerna', name: 'North Lerna', lat: -55, lon: east(290), height: [150, 150] },
    ...{ reach: null, seen: ['newHorizons'] },
  },
];

const VISITS: readonly Visit[] = ['voyager1', 'voyager2', 'galileo', 'newHorizons'];

/** Days on which a spacecraft looked at all of Io, and what it saw. Galileo's list is not complete. */
const RECORDS: readonly {
  visit: Visit;
  from: number;
  to: number;
  heights: Record<string, number>;
}[] = [
  {
    visit: 'voyager1',
    from: calendarToTdb(1979, 3, 2),
    to: calendarToTdb(1979, 3, 9),
    heights: { pele: 300, masubi: 64 },
  },
  {
    visit: 'voyager2',
    from: calendarToTdb(1979, 7, 7),
    to: calendarToTdb(1979, 7, 11),
    heights: {},
  },
  {
    visit: 'newHorizons',
    from: calendarToTdb(2007, 2, 24),
    to: calendarToTdb(2007, 3, 4),
    // Tvashtar on 1 March: NASA/JPL, “Tvashtar in Motion”, PIA09665.
    heights: { tvashtar: 330, masubi: 80 },
  },
];
const recordAt = (tdb: number) => RECORDS.find(({ from, to }) => tdb >= from && tdb < to);

/** Whether the plumes of a date are those that a spacecraft saw. */
export const isPlumeRecord = (tdb: number): boolean => recordAt(tdb) !== undefined;

/**
 * Share of the time that a plume is taken to be active: on how many of the four visits it was seen.
 * Together that makes nine at once, about as many as each spacecraft found.
 */
export const plumeShare = ({ seen }: Plume): number => seen.length / VISITS.length;

/** Days that a plume stays as it is on dates without a record. They last for months to years. */
const TURN_DAYS = { shortest: 120, longest: 400 };

export interface ActivePlume {
  plume: Plume;
  /** Km. */
  height: number;
  /** How far out it falls to the ground, km. */
  reach: number;
  /** From 0 to 1 as it starts or dies down. */
  strength: number;
}

const middle = ([low, high]: Plume['height'], share: number) => low + (high - low) * share;

/**
 * How strongly a plume blows on a date without a record, and how high. The dates are made up; only
 * how often it happens has a reason.
 */
function exampleOf(plume: Plume, index: number, tdb: number): { height: number; strength: number } {
  const days = TURN_DAYS.shortest + (TURN_DAYS.longest - TURN_DAYS.shortest) * chance(index, 1.3);
  const at = tdb / days + chance(index, 4.1);
  const turn = Math.floor(at);
  const isOn = (which: number) => chance(which + 0.37, index + 8.2) < plumeShare(plume);
  const height = middle(plume.height, chance(turn, index + 0.9));
  if (!isOn(turn)) return { height, strength: 0 };
  // It takes a few days to start and to die down.
  const since = (at - turn) * days;
  const left = days - since;
  const rise = isOn(turn - 1) ? 1 : Math.min(1, since / 3);
  const fall = isOn(turn + 1) ? 1 : Math.min(1, left / 3);
  return { height, strength: Math.min(rise, fall) };
}

/**
 * Where grains come down that leave the vent in all directions at the same speed: twice as far out as
 * they rise. The giants that were measured, Pele and Tvashtar, are just as wide.
 */
const FREE_REACH = 2;

/** All plumes, in the order of `plumes`, with a strength of 0 for those that are quiet. */
export function plumesAt(tdb: number): ActivePlume[] {
  const record = recordAt(tdb);
  return plumes.map((plume, index) => {
    const { height, strength } = record
      ? {
          height: record.heights[plume.id] ?? middle(plume.height, 0.5),
          strength: plume.seen.includes(record.visit) ? 1 : 0,
        }
      : exampleOf(plume, index, tdb);
    return { plume, height, strength, reach: plume.reach ?? FREE_REACH * height };
  });
}

/** The active ones, tallest first. */
export const activePlumes = (tdb: number): ActivePlume[] =>
  plumesAt(tdb)
    .filter(({ strength }) => strength > 0)
    .sort((a, b) => b.height - a.height);
