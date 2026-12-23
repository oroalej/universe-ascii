import {
  DAYS_PER_JULIAN_YEAR,
  GM_SUN,
  SECONDS_PER_DAY,
  SPEED_OF_LIGHT_KMS,
} from '@/core/constants.ts';
import { addScaled, length, scale, sub, type Vec3 } from '@/core/math/vec3.ts';
import { type PacedStage, ramp, tellStages } from '@/core/stories/stages.ts';
import { LIGHT_YEAR_KM, PARSEC_KM, SUN_RADIUS_KM } from '@/core/stars/position.ts';
import { type Fall, fallOf, followFall, type Hole, lapTime } from '@/core/tides/fall.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import numbers from '@/core/tides/star.json';

/**
 * AT2019qiz: a star that a black hole tore apart, seen in 2019 in a spiral galaxy in Eridanus. Mass of the
 * hole, mass of the star and how close it came: the fit to its light by Nicholl et al. 2020, MNRAS
 * 499, 482, table 2 and section 5.2.
 */
export const EVENT = {
  /** Suns. Other ways to weigh it give 0.6 to 3.3 million, with a factor of 2 to 3 either way. */
  hole: 10 ** 5.89,
  star: 0.97,
  /** Distance at which the hole pulls as hard as the star holds itself, over the closest distance. */
  depth: 0.86,
  /** Share of the star that the fit takes off. */
  torn: 0.75,
  /** Redshift 0.01513. */
  distanceKm: 65.6e6 * PARSEC_KM,
  /** Days from the closest approach to the greatest light, from how fast the cloud of gas grew. */
  peak: 30.6,
  /** erg/s, and in all, erg. */
  peakPower: 3.6e43,
  energy: 1.0e50,
  /** km/s: the cloud, and the fastest gas. */
  cloud: 2200,
  wind: 10_000,
  /** Kelvin, up to the greatest light and later. */
  warmth: [20_000, 15_000],
} as const;

/** When its light would have shown the closest approach here: 8 October 2019 was the greatest light. */
export const BROKEN_UP = calendarToTdb(2019, 10, 8) - EVENT.peak;

/** Radius of a young star of this mass, in Suns: Tout et al. 1996, MNRAS 281, 257, for the metals of the Sun. */
export const STAR_RADIUS = 0.859;
export const STAR_KM = STAR_RADIUS * SUN_RADIUS_KM;
const STAR_GM = GM_SUN * EVENT.star;
/** The unit of time of the simulation, in days: about 21 minutes. The star swings about as fast as this. */
export const UNIT_DAYS = Math.sqrt(STAR_KM ** 3 / STAR_GM) / SECONDS_PER_DAY;

/** G M / c^2, km. The point of no return is at twice this. */
export const GRAVITATIONAL_KM = (GM_SUN * EVENT.hole) / SPEED_OF_LIGHT_KMS ** 2;
/** In units of the simulation: lengths in radii of the star, and its G M is 1. */
export const HOLE: Hole = {
  gm: EVENT.hole / EVENT.star,
  gravitational: GRAVITATIONAL_KM / STAR_KM,
};
/** Where the hole pulls the near and the far side of the star apart as hard as the star holds together. */
export const TIDAL_RADIUS = Math.cbrt(HOLE.gm);
export const CLOSEST = TIDAL_RADIUS / EVENT.depth;

/** What the simulation gave, see tools/tides/README.md. Shares of the star, days, and km/s. */
export const TORN = numbers;

/** The star on its way in: a parabola around the hole, closest on the first axis at time 0. */
export const INWARD: Fall = (() => {
  const { gm, gravitational } = HOLE;
  const speed = Math.sqrt(((2 * gm) / CLOSEST) * (1 + (3 * gravitational) / CLOSEST));
  return fallOf([CLOSEST, 0, 0], [0, speed, 0], 0, HOLE);
})();

/** What is left of the star, on its way after the simulation ends. */
export const LEFTOVER: Fall | null = numbers.core
  ? fallOf(numbers.core.place as Vec3, numbers.core.speed as Vec3, numbers.end, HOLE)
  : null;
/** The way of a typical piece of the half that escapes, and of the half that comes back. */
const HALVES = numbers.examples.map(([x, y, z, u, v, w]) =>
  fallOf([x, y, z], [u, v, w], numbers.end, HOLE),
);
/** Where those two are, km from the hole. */
export const halvesAt = (days: number): [escapes: Vec3, returns: Vec3] =>
  HALVES.map((fall) => {
    const { place } = followFall(fall, days / UNIT_DAYS, HOLE);
    return scale(place, place, STAR_KM);
  }) as [Vec3, Vec3];

/** Radius of what is left, in radii of the star: a guess, that it is as dense as before. */
export const LEFTOVER_RADIUS = Math.cbrt(1 - numbers.torn);

/** How far what is left has moved away from the way of the whole star by the end of the simulation. */
const STRAYED: Vec3 = LEFTOVER
  ? sub([0, 0, 0], numbers.core.place as Vec3, followFall(INWARD, numbers.end, HOLE).place)
  : [0, 0, 0];

/** Where the star or what is left of it is, in its radii from the hole. The time is that of the simulation. */
export function starAt(time: number): Vec3 {
  if (time > numbers.end && LEFTOVER) return followFall(LEFTOVER, time, HOLE).place;
  const { place } = followFall(INWARD, time, HOLE);
  return addScaled(place, place, STRAYED, ramp(time, 0, numbers.end) ** 2);
}
/** The same in km, for days from its closest approach. */
export const starPlaceAt = (days: number): Vec3 => {
  const place = starAt(days / UNIT_DAYS);
  return scale(place, place, STAR_KM);
};

/**
 * How much harder the hole pulls on the side of the star that faces it than on its middle, over the gravity at
 * the star's own surface.
 */
export const starPull = (days: number): number =>
  2 * ((TIDAL_RADIUS * STAR_KM) / length(starPlaceAt(days))) ** 3;

/** Days until gas that is bound this tightly comes back to the hole. */
export const backAfter = (fall: Fall): number => (fall.at + lapTime(fall, HOLE)) * UNIT_DAYS;

/** Gas that comes back, Suns per year, a number of days after the star broke up. */
export function returning(days: number): number {
  const rows = numbers.rate;
  const next = rows.findIndex(([day]) => day > days);
  if (next <= 0) return 0;
  const [[from, before], [to, after]] = [rows[next - 1], rows[next]];
  return before * (after / before) ** (Math.log(days / from) / Math.log(to / from));
}

/** Gas that has come back, Suns, up to that day. */
export function returned(days: number): number {
  const rows = numbers.rate;
  let sum = 0;
  for (let i = 1; i < rows.length && rows[i - 1][0] < days; i++) {
    const to = Math.min(days, rows[i][0]);
    sum += (returning(rows[i - 1][0] + 1e-9) + returning(to - 1e-9)) * 0.5 * (to - rows[i - 1][0]);
  }
  return sum / DAYS_PER_JULIAN_YEAR;
}

/**
 * Light of the event, erg/s: the curves that Nicholl et al. 2020 fitted to it, section 5.1. It was
 * followed for about half a year.
 */
export function lightAt(days: number): number {
  if (days <= 0) return 0;
  const since = days / EVENT.peak;
  return EVENT.peakPower * (since < 1 ? since ** 1.99 : since ** -2.54);
}
/** The Sun, erg/s: IAU 2015 Resolution B3. */
export const SUN_POWER = 3.828e33;

const COOLS_IN = 20;
export function warmthAt(days: number): number {
  const [hot, cooler] = EVENT.warmth;
  return hot + (cooler - hot) * ramp(days, EVENT.peak, EVENT.peak + COOLS_IN);
}

const CM_PER_KM = 1e5;
/** erg / (cm² s K⁴) */
const STEFAN_BOLTZMANN = 5.670374e-5;
/**
 * Radius of the glowing cloud that telescopes saw, km. It grows by 2,200 km/s, then stays as it is while it
 * cools, and shrinks as its light fades.
 */
export function cloudRadius(days: number): number {
  const widest = EVENT.cloud * EVENT.peak * SECONDS_PER_DAY;
  if (days <= EVENT.peak) return EVENT.cloud * Math.max(0, days) * SECONDS_PER_DAY;
  const area = lightAt(days) / (STEFAN_BOLTZMANN * warmthAt(days) ** 4);
  return Math.min(widest, Math.sqrt(area / (4 * Math.PI)) / CM_PER_KM);
}

/**
 * Bursts of X-rays every two days, seen from December 2023 on: Nicholl et al. 2024, Nature 634, 804.
 * They fit something small that falls through the disc of gas again and again.
 */
export const BURSTS = {
  /** Hours from one to the next, and how long each lasts. */
  every: 48.4,
  last: 9,
  /** The first that was noticed, by the Chandra telescope, and the last of that series. Days after the star broke up. */
  seen: [calendarToTdb(2023, 12, 9) - BROKEN_UP, calendarToTdb(2024, 3, 14) - BROKEN_UP],
  /** Suns, from the disc: 2 million, more than the light of 2019 gave. */
  hole: 10 ** 6.3,
} as const;
/** If it crosses the disc twice in each lap, km. */
export const VISITOR_KM = Math.cbrt(
  GM_SUN * EVENT.hole * ((2 * BURSTS.every * 3600) / (2 * Math.PI)) ** 2,
);
/** Once around and through the disc twice. Laps since the first burst that is told. */
export const visitorLaps = (days: number): number =>
  ((days - BURSTS.seen[0]) * 24) / (2 * BURSTS.every);
/** The disc four years after the star broke up: out to 600 G M / c^2 for the hole of that paper, km. */
const DISC_KM = (600 * GM_SUN * BURSTS.hole) / SPEED_OF_LIGHT_KMS ** 2;
/** Gas that falls back settles at about twice its closest distance, km, days after the star broke up. */
const DISC_FORMS = { radius: 2 * CLOSEST * STAR_KM, day: 45 };
/** How far out the disc reaches, km. How it grows in between is a sketch. */
export const discRadius = (days: number): number =>
  DISC_FORMS.radius *
  (DISC_KM / DISC_FORMS.radius) **
    (Math.log(Math.max(days, DISC_FORMS.day) / DISC_FORMS.day) /
      Math.log(BURSTS.seen[0] / DISC_FORMS.day));

/** How bright a burst is at a moment, 0 to 1. */
export function burstAt(days: number): number {
  const since = visitorLaps(days) * 2;
  const hours = (since - Math.round(since)) * BURSTS.every;
  return Math.exp(-((hours / (BURSTS.last / 2.6)) ** 2));
}

export const DISTANCE_LIGHT_YEARS = EVENT.distanceKm / LIGHT_YEAR_KM;

const HOUR = 1 / 24;
/** The story, in days from the closest approach. */
export const starStory = tellStages<PacedStage>(
  [
    {
      id: 'falling-in',
      name: 'Falling in',
      also: 'tidal disruption event at2019qiz spaghettification',
      text: 'A star about as heavy as the Sun falls towards a black hole of 780,000 Suns, on an orbit that takes it closer than Mercury is to the Sun. The black disc ahead is ten times as wide as the star.',
      end: -0.6 * HOUR,
      seconds: 12,
    },
    {
      id: 'torn-apart',
      name: 'Torn apart',
      also: 'spaghettified stretched tide',
      text: 'The hole pulls the near side of the star much harder than the far side. For less than an hour that difference is stronger than the star’s own gravity. Gas streams off at both ends, and what follows is a thread.',
      end: 5 * HOUR,
      seconds: 19,
      dense: { at: 'start', floor: 0.7 * HOUR },
    },
    {
      id: 'thread',
      name: 'A thread of gas',
      also: 'debris stream',
      text: 'The outer half of the gas got a push and leaves for good. The inner half is still held by the hole, and will come back. No other force matters any more: every piece follows its own long orbit.',
      end: 14,
      seconds: 15,
      dense: { at: 'start', floor: 0.12 },
    },
    {
      id: 'falling-back',
      name: 'Falling back',
      also: 'accretion flare outflow',
      text: 'The gas that comes back meets the gas behind it. It heats up, gathers in a disc around the hole, and shines. A glowing cloud grows around it by 2,200 km every second. That cloud is what telescopes saw.',
      end: 75,
      seconds: 17,
    },
    {
      id: 'fading',
      name: 'Fading',
      also: 'accretion disc',
      text: 'Less and less gas comes back, and the light fades within months. A flat, hot disc stays around the hole for years.',
      end: BURSTS.seen[0] - 2,
      seconds: 11,
      dense: { at: 'start', floor: 40 },
    },
    {
      id: 'bursts',
      name: 'Bursts every two days',
      also: 'quasi-periodic eruptions qpe x-rays chandra',
      text: 'In December 2023 the Chandra telescope saw something new: a burst of X-rays every 48 hours. It fits something small, a star or a black hole, that falls through the disc again and again.',
      end: BURSTS.seen[0] + 9.2,
      seconds: 25,
    },
  ],
  -5 * HOUR,
);
