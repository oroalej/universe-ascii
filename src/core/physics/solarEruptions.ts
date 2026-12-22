import { sun } from '@/core/bodies/catalog/sun.ts';
import { DEG, SECONDS_PER_DAY, TAU } from '@/core/constants.ts';
import { direction, ECLIPTIC_TO_ICRF } from '@/core/math/frames.ts';
import { apply, applyTranspose, identity } from '@/core/math/mat3.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { bodyToIcrf } from '@/core/orientation/index.ts';
import { solarLongitude } from '@/core/physics/meteors.ts';
import {
  cloudFront,
  type CloudFlight,
  type CloudShape,
  SEEN_AT,
  shapeOfWidth,
  SOLAR_RADIUS_KM,
} from '@/core/physics/plasmaCloud.ts';
import { chance, solarState, spotGroups } from '@/core/physics/solarField.ts';
import { recordedEruptions, STORM } from '@/core/physics/solarStorm.ts';
import { calendarToTdb } from '@/core/time/index.ts';

const MINUTE = 60 / SECONDS_PER_DAY;
const HOUR = 1 / 24;

/** A place on the Sun, on axes that turn with it, radians. */
export interface SunPlace {
  latitude: number;
  longitude: number;
}

export interface Flare {
  start: number;
  peak: number;
  /** X-rays at the peak, W/m² at the Earth between 0.1 and 0.8 nm. */
  flux: number;
}

export interface Cloud extends CloudFlight, CloudShape {
  /** The way it flies, where that place on the Sun pointed at the start. */
  toward: SunPlace;
  /** Of its long side to the equator, radians. */
  tilt: number;
}

export interface Eruption {
  id: string;
  start: number;
  place: SunPlace;
  flare: Flare | null;
  cloud: Cloud | null;
  /** False for one that is made up, as frequent and as strong as they are on average. */
  recorded: boolean;
}

/** Whether every eruption of that time is a real one. */
export const isRecorded = (tdb: number): boolean => tdb >= STORM.start && tdb < STORM.end;

/** Longitude on the Sun of the middle of its disc as seen from the Earth, radians. */
export function longitudeFacingEarth(tdb: number): number {
  const toEarth = direction(solarLongitude(tdb) + 180, 0);
  apply(toEarth, ECLIPTIC_TO_ICRF, toEarth);
  const [x, y] = applyTranspose([0, 0, 0], bodyToIcrf(sun.rotation!, tdb, identity()), toEarth);
  return Math.atan2(y, x);
}

/** From degrees north, and west of the middle of the disc: the way the Sun turns. */
const placeSeenFromEarth = (north: number, west: number, tdb: number): SunPlace => ({
  latitude: north * DEG,
  longitude: longitudeFacingEarth(tdb) + west * DEG,
});

/** Unit vector to a place, on the axes of the Sun. */
export const towards = ({ latitude, longitude }: SunPlace): Vec3 =>
  direction(longitude / DEG, latitude / DEG);

/** Flux of class A1, B1, C1, M1 and X1, W/m²: NOAA. */
const CLASSES = { A: 1e-8, B: 1e-7, C: 1e-6, M: 1e-5, X: 1e-4 };

export const fluxOf = (name: string): number =>
  CLASSES[name[0] as keyof typeof CLASSES] * Number(name.slice(1));

/** Such as "X5.8". */
export function flareClass(flux: number): string {
  // A tenth below the limit rounds up into the next class.
  const [letter, unit] = Object.entries(CLASSES).findLast(([, from]) => flux >= from * 0.995) ?? [
    'A',
    CLASSES.A,
  ];
  return `${letter}${(flux / unit).toFixed(1)}`;
}

/**
 * Minutes from the start of a flare to its peak, and from there until half of it is gone: medians of
 * 49,409 flares, Veronig et al. 2002, A&A 382, 1070, arXiv astro-ph/0207234.
 */
const PACE = [
  { from: CLASSES.X, rise: 13, decay: 14 },
  { from: CLASSES.M, rise: 10, decay: 12 },
  { from: 0, rise: 6, decay: 6 },
];
const paceOf = (flux: number) => PACE.find(({ from }) => flux >= from)!;

/** X-rays of a flare compared with its peak, 0 to 1. */
export function flareLight({ start, peak, flux }: Flare, tdb: number): number {
  if (tdb <= start) return 0;
  if (tdb < peak) return ((tdb - start) / (peak - start)) ** 2;
  return 2 ** (-(tdb - peak) / (paceOf(flux).decay * MINUTE));
}

/**
 * Loops of hot plasma that stay behind over a flare. They cool and rain down while higher ones light
 * up: for four hours on average (20 flares of class X, arXiv 1604.01510), and up to a height of 65,000
 * km after nine hours over the X8.2 flare of 10 September 2017 (arXiv 2007.13377). That smaller flares
 * have lower loops is an estimate.
 */
export function flareLoops(
  { start, flux }: Flare,
  tdb: number,
): { height: number; heat: number; light: number } | null {
  const hours = (tdb - start) / HOUR;
  if (hours <= 0) return null;
  const strength = Math.min(1, (flux / 8.2e-4) ** 0.25);
  const light = Math.min(1, hours / 0.2) * Math.exp(-(((hours / (6 * strength)) ** 2) as number));
  if (light < 0.02) return null;
  return {
    height: 65_000 * strength * (0.25 + 0.75 * (1 - Math.exp(-hours / 2.5))),
    heat: Math.exp(-hours / 1.2),
    light,
  };
}

/** Average sunspot number at the busiest time, on the scale of the formula below: an estimate. */
const MOST_SPOTS = 110;
/** The weakest flares that are drawn. */
export const SMALLEST = fluxOf('C3.0');
/** Every step down in strength has more flares: Yashiro et al. 2006, arXiv astro-ph/0609197. */
const STEEPNESS = 2.16 - 1;

/**
 * Flares per day that are at least this strong. For M and X: 3.09 per year for each sunspot of the
 * smoothed sunspot number, Australian Space Weather Forecasting Centre.
 */
export const flaresPerDay = (activity: number, flux: number): number =>
  ((3.09 * MOST_SPOTS * activity) / 365.25) * (flux / CLASSES.M) ** -STEEPNESS;

/** Chance that a flare comes with a cloud: Yashiro et al. 2006, arXiv astro-ph/0609197. */
export const cloudChance = (flux: number): number =>
  Math.min(1, Math.max(0, 0.332 * (Math.log10(flux) + 6.3)));

/**
 * Average speed in km/s and width in degrees of clouds in quiet and in busy years: Webb & Howard
 * 2012, Living Reviews in Solar Physics 9, 3 (SOHO/LASCO).
 */
const CLOUDS = { quiet: { speed: 280, width: 47 }, busy: { speed: 550, width: 61 } };

const between = (from: number, to: number, share: number) => from + (to - from) * share;
/** Chances in a bell curve around 0 with a width of 1. */
const bell = (a: number, b: number) =>
  Math.sqrt(-2 * Math.log(1 - 0.999 * chance(a, b))) * Math.cos(TAU * chance(b + 0.7, a));

/** A made-up cloud. Stronger flares throw out faster ones. */
function exampleCloud(
  { start, place, flux }: { start: number; place: SunPlace; flux: number | null },
  seed: number,
): Cloud {
  const { activity } = solarState(start);
  const usual = between(CLOUDS.quiet.speed, CLOUDS.busy.speed, activity);
  const push = flux === null ? 0.85 : (flux / CLASSES.M) ** 0.25;
  const speed = Math.min(2500, usual * push * Math.exp(0.4 * bell(seed, 3.1)));
  const width = between(CLOUDS.quiet.width, CLOUDS.busy.width, activity) * (speed / usual) ** 0.6;
  const rise = ((SEEN_AT - 1) * SOLAR_RADIUS_KM) / speed / SECONDS_PER_DAY;
  return {
    ...{ start, speed, toward: place, ...shapeOfWidth(Math.min(130, Math.max(20, width))) },
    // Clouds without a flare gather speed for longer.
    seen: start + rise * (flux === null ? 3 : 1.6),
    tilt: (chance(seed, 5.3) - 0.5) * TAU * 0.4,
  };
}

/** Flares of one day, counted from J2000. */
function exampleFlares(day: number): Eruption[] {
  const { activity } = solarState(day);
  const groups = spotGroups(day);
  if (groups.length === 0) return [];
  const eruptions: Eruption[] = [];
  const perDay = flaresPerDay(activity, SMALLEST);
  // Waiting times between things that happen by chance.
  let start = day;
  for (let i = 0; i < 40; i++) {
    start -= Math.log(1 - 0.9999 * chance(day + 0.13, i * 1.7)) / perDay;
    if (start >= day + 1) break;
    const seed = day * 41 + i;
    const flux = Math.min(1.5e-3, SMALLEST * (1 - 0.9999 * chance(seed, 2.9)) ** (-1 / STEEPNESS));
    // Most flares come from the few groups with the most tangled field.
    const group = groups[Math.floor(groups.length * chance(seed, 4.3) ** 2)];
    const place = {
      latitude: group.latitude + (chance(seed, 6.1) - 0.5) * 5 * DEG,
      longitude: group.longitude + (chance(seed, 7.7) - 0.5) * 12 * DEG,
    };
    const flare = { start, flux, peak: start + paceOf(flux).rise * MINUTE };
    const cloud =
      chance(seed, 8.9) < cloudChance(flux) ? exampleCloud({ start, place, flux }, seed) : null;
    eruptions.push({ id: `flare-${seed}`, recorded: false, start, place, flare, cloud });
  }
  return eruptions;
}

/** The average of the shapes that were measured in the storm of 2024, for clouds seen head-on. */
const HEAD_ON_WIDTH = (() => {
  const shapes = recordedEruptions.flatMap(({ cloud }) => cloud?.shape ?? []);
  const widths = shapes.map(({ halfAngle, ratio }) => 2 * (halfAngle + Math.asin(ratio) / DEG));
  return widths.reduce((sum, width) => sum + width, 0) / widths.length;
})();

const storm: readonly Eruption[] = recordedEruptions.map((entry, index) => {
  const flux = entry.flare === null ? null : fluxOf(entry.flare);
  // Where one of the two times is missing, the flare rises as fast as they usually do.
  const rise = paceOf(flux ?? 0).rise * MINUTE;
  const start = entry.start ?? entry.peak! - rise;
  const place = placeSeenFromEarth(entry.north, entry.west, start);
  const { cloud } = entry;
  const measured = cloud?.shape;
  return {
    ...{ id: `storm-${index}`, recorded: true, start, place },
    flare: flux === null ? null : { start, flux, peak: entry.peak ?? start + rise },
    cloud: cloud && {
      ...{ start, seen: cloud.seen, speed: cloud.speed },
      ...(cloud.unhindered && { drag: 0 }),
      ...(measured
        ? {
            halfAngle: measured.halfAngle * DEG,
            ratio: measured.ratio,
            tilt: measured.tilt * DEG,
            toward: placeSeenFromEarth(measured.north, measured.west, start),
          }
        : {
            ...shapeOfWidth(Math.min(HEAD_ON_WIDTH, cloud.width ?? HEAD_ON_WIDTH)),
            ...{ tilt: 0, toward: place },
          }),
    },
  };
});

/** Loops of hot plasma that always stand over a group of spots. */
export interface ActiveRegion {
  id: string;
  place: SunPlace;
  /** Of the highest loops, km. */
  height: number;
}

/**
 * Heights of the largest loops over a group of spots, km. Half circles as long as they are at most,
 * 10,000 to 100,000 km: Reale 2010, Living Reviews in Solar Physics 7, 5, arXiv 1010.5927.
 */
const LOOPS = { low: 16_000, high: 32_000 };
/** The group behind the storm of May 2024, region 13664, was seen from 1 to 14 May. */
const STORM_REGION = {
  seen: { from: calendarToTdb(2024, 5, 1), to: STORM.end },
  // Around the middle of its days, S19 W24 on 9 May as NOAA reported it.
  place: placeSeenFromEarth(-19, 24, calendarToTdb(2024, 5, 9)),
};

/** All groups on a date. But for the one of the storm, their places are made up. */
export function activeRegions(tdb: number): ActiveRegion[] {
  const regions = spotGroups(tdb).map(({ latitude, longitude, strength }, index) => ({
    id: `region-${index}-${longitude.toFixed(3)}`,
    place: { latitude, longitude },
    height: between(LOOPS.low, LOOPS.high, strength - 0.5),
  }));
  const { seen, place } = STORM_REGION;
  if (tdb < seen.from || tdb > seen.to) return regions;
  return [{ id: 'region-13664', place, height: LOOPS.high }, ...regions];
}

/**
 * An arch of cool, dense plasma that hangs in the corona for days. In front of the disc it is dark,
 * and is then called a filament.
 */
export interface Prominence {
  id: string;
  place: SunPlace;
  /** Of its long side to the equator, radians. */
  tilt: number;
  /** Km. */
  length: number;
  height: number;
  /** From 0 to 1 as it forms or fades. */
  light: number;
  /** How far it has come off the Sun, km. */
  lift: number;
}

/**
 * How many there are on the whole Sun. An average image shows ten on the half that we see: 67,432
 * in 6,564 images from 1988 to 2013, Hao et al. 2015, ApJS 221, 33, arXiv 1511.04692. How the number
 * follows the cycle is an estimate.
 */
const PROMINENCES = { quiet: 8, busy: 32 };
/** Days that one lasts. They live for hours to months: Parenti 2014, Living Reviews 11, 1. */
const LIVES = { shortest: 5, longest: 25 };
/**
 * Before most eruptions it rises for 4.4 hours at 2.1 km/s. A cloud follows 72% of them. Averages of
 * McCauley et al. 2015, Solar Physics 290, 1703, arXiv 1505.02090.
 */
const LIFT_OFF = { days: 4.4 * HOUR, speed: 2.1, withCloud: 0.72 };

interface Life extends Omit<Prominence, 'light' | 'lift'> {
  start: number;
  end: number;
  eruption: Eruption | null;
}

const lives = new Map<string, Life | null>();

/** One of the prominences that take turns in a slot. */
function lifeOf(slot: number, turn: number): Life | null {
  const id = `prominence-${slot}-${turn}`;
  const known = lives.get(id);
  if (known !== undefined) return known;
  const days = between(LIVES.shortest, LIVES.longest, chance(slot, 1.9));
  const start = (turn + chance(slot, 2.3)) * days;
  const end = start + days;
  const seed = turn * 57 + slot;
  let life: Life | null = null;
  if (slot < between(PROMINENCES.quiet, PROMINENCES.busy, solarState(start).activity)) {
    // Mostly 10 to 30 degrees from the equator, and hardly any beyond 60 (Hao et al. 2015).
    const from = Math.min(65, Math.abs(22 + 13 * bell(seed, 1.1)));
    const place = {
      latitude: (slot % 2 === 0 ? 1 : -1) * from * DEG,
      longitude: TAU * chance(seed, 3.7),
    };
    // Three of four are shorter than 100,000 km (Hao et al. 2015). Most are about 40,000 km high, and
    // they range from 25,000 to 150,000 km (Loboda & Bogachev 2015, arXiv 1506.09102).
    const length = Math.min(500_000, Math.max(30_000, 65_000 * Math.exp(0.62 * bell(seed, 4.9))));
    const height = Math.min(
      150_000,
      25_000 + 22_000 * (length / 65_000) ** 0.5 * -Math.log(1 - 0.98 * chance(seed, 6.7)),
    );
    const erupts = !isRecorded(end) && chance(seed, 8.3) < LIFT_OFF.withCloud;
    life = {
      ...{ id, start, end, place, length, height, tilt: (chance(seed, 9.1) - 0.5) * TAU * 0.33 },
      eruption: erupts
        ? {
            ...{ id: `eruption-${seed}`, recorded: false, start: end, place, flare: null },
            cloud: exampleCloud({ start: end, place, flux: null }, seed),
          }
        : null,
    };
  }
  if (lives.size > 2000) lives.clear();
  lives.set(id, life);
  return life;
}

/** Everybody who holds a slot at some time in a span. */
function livesBetween(from: number, to: number): Life[] {
  return Array.from({ length: PROMINENCES.busy }, (_, slot) => {
    const days = between(LIVES.shortest, LIVES.longest, chance(slot, 1.9));
    const first = Math.floor(from / days - chance(slot, 2.3));
    const last = Math.floor(to / days - chance(slot, 2.3));
    return Array.from({ length: last - first + 1 }, (__, i) => lifeOf(slot, first + i));
  })
    .flat()
    .filter((life) => life !== null);
}

/** Radii of the Sun at which the front of a cloud has torn its prominence apart, and days to get there. */
const TORN = { from: 1.6, to: 2.8, days: 1 };

/** All prominences on a date. Their places are made up. */
export function prominencesAt(tdb: number): Prominence[] {
  return livesBetween(tdb - TORN.days, tdb).flatMap(({ start, end, eruption, ...life }) => {
    if (!eruption?.cloud) {
      // It fades within a day.
      return tdb < end ? [{ ...life, light: Math.min(1, tdb - start, end - tdb), lift: 0 }] : [];
    }
    const rising = Math.min(LIFT_OFF.days, Math.max(0, tdb - (end - LIFT_OFF.days)));
    // Then the cloud takes it along, and it trails behind the front.
    const front = cloudFront(eruption.cloud, tdb).distance / SOLAR_RADIUS_KM;
    const whole = Math.min(1, (TORN.to - front) / (TORN.to - TORN.from));
    if (whole <= 0) return [];
    return [
      {
        ...life,
        light: Math.min(1, tdb - start) * whole,
        lift: rising * SECONDS_PER_DAY * LIFT_OFF.speed + 0.72 * (front - 1) * SOLAR_RADIUS_KM,
      },
    ];
  });
}

const days = new Map<number, readonly Eruption[]>();

/** Eruptions that begin within a day, counted from J2000, in order. */
function eruptionsOn(day: number): readonly Eruption[] {
  const known = days.get(day);
  if (known) return known;
  const within = ({ start }: Eruption) => start >= day && start < day + 1;
  const made = [
    ...exampleFlares(day),
    ...livesBetween(day, day + 1).flatMap(({ eruption }) => eruption ?? []),
  ].filter((eruption) => within(eruption) && !isRecorded(eruption.start));
  const all = [...storm.filter(within), ...made].sort((a, b) => a.start - b.start);
  if (days.size > 400) days.clear();
  days.set(day, all);
  return all;
}

/** All eruptions that begin in a span, in order. */
export function eruptionsBetween(from: number, to: number): Eruption[] {
  const out: Eruption[] = [];
  for (let day = Math.floor(from); day <= Math.floor(to); day++) {
    for (const eruption of eruptionsOn(day)) {
      if (eruption.start >= from && eruption.start <= to) out.push(eruption);
    }
  }
  return out;
}
