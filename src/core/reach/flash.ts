import { AU_KM, SPEED_OF_LIGHT_KMS } from '@/core/constants.ts';
import { MPC_KM, reachOf, yearsToReach } from '@/core/cosmos/cosmology.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';

/** One flash of light, from the moment it leaves the Earth until nothing is left that it can still reach. */

export const SECONDS_PER_YEAR = LIGHT_YEAR_KM / SPEED_OF_LIGHT_KMS;
const SECONDS_PER_GYR = SECONDS_PER_YEAR * 1e9;
/** From this many years on, the growth of space on the way counts. */
const GROWING_YEARS = 1e6;

/** How far the flash has got, km, on a map of the universe of today. */
export const flashReach = (elapsed: number): number =>
  elapsed < GROWING_YEARS * SECONDS_PER_YEAR
    ? elapsed * SPEED_OF_LIGHT_KMS
    : reachOf(elapsed / SECONDS_PER_GYR) * MPC_KM;

/** Seconds until it has got that far. Infinite for what it can never reach. */
export const flashArrival = (km: number): number =>
  km < GROWING_YEARS * LIGHT_YEAR_KM
    ? km / SPEED_OF_LIGHT_KMS
    : yearsToReach(km / MPC_KM) * SECONDS_PER_GYR;

/** Seconds until an answer could be back, for one that is sent at once. The way back is as long, on the same map. */
export const answerArrival = (km: number): number => flashArrival(2 * km);

/** Seconds of the story before the flash. */
export const COUNTDOWN = 1.6;

const STAGES: readonly StageText[] = [
  {
    id: 'moon',
    name: 'To the Moon',
    also: 'speed of light flash real time one second',
    seconds: 6,
    text: 'A flash of light leaves the Earth in all directions, at 299,792 km per second. Nothing can go faster. These first seconds run in real time: the flash is as slow, or as fast, as you see it here.',
  },
  {
    id: 'planets',
    name: 'Past the planets',
    also: 'eight minutes sunlight',
    seconds: 16,
    text: 'From now on time speeds up more and more. Light needs minutes to the Sun and to the planets near it, and hours to the outer ones. A spacecraft out there has to steer itself: help from home would come far too late.',
  },
  {
    id: 'edge',
    name: 'Out of the solar system',
    also: 'oort cloud light-day',
    seconds: 13,
    text: 'After a day the flash has passed the furthest thing that people ever built. Then comes a long, empty stretch. A cloud of icy bodies, the Oort cloud, is thought to surround the Sun out there. The flash needs more than a year to get out of it.',
  },
  {
    id: 'stars',
    name: 'The nearest stars',
    also: 'light-year proxima centauri',
    seconds: 14,
    text: 'After 4 years and 3 months the flash reaches Proxima Centauri, the star next to the Sun. Every ten years or so it now gets to more stars than in the ten years before. Whoever is there sees the Earth as it was when the flash left.',
  },
  {
    id: 'galaxy',
    name: 'Across the Milky Way',
    also: 'galactic centre',
    seconds: 15,
    text: 'Hundreds, then thousands of years go by. Light needs about 26,700 years to the middle of the Milky Way, and even longer to its far side. When light that arrives here now left the middle, the last ice age was coldest.',
  },
  {
    id: 'galaxies',
    name: 'To other galaxies',
    also: 'andromeda million years',
    seconds: 13,
    text: 'After 2.5 million years the flash is at the Andromeda Galaxy. Between the groups of galaxies space grows while the light is on its way, so the galaxies move away ahead of it.',
  },
  {
    id: 'never',
    name: 'Never any further',
    also: 'event horizon limit cosmic',
    seconds: 15,
    text: 'Space grows faster and faster. A flash that leaves today never catches up with anything that is more than 16.6 billion light-years away today. Most of the galaxies that we can see are beyond that limit: we see their past, but they are out of reach for ever.',
  },
];

/** Seconds of the story, and the power of ten of the seconds that the flash gains on real time. */
const pace = wayThrough([
  [0, -2.4],
  [4.6, -0.5],
  [6, 0.7],
  [9, 2.35],
  [11, 2.75],
  [16, 3.45],
  [22, 4.35],
  [27, 5],
  [31, 6.4],
  [35, 7.9],
  [42, 8.85],
  [49, 9.7],
  [56, 11.4],
  [64, 12.4],
  [71, 14.2],
  [77, 15.9],
  [84, 17.6],
  [90, 18.7],
  [92, 18.75],
]);
const HEAD_START = 10 ** pace(0);

/** Seconds since the flash left. */
const elapsedAt = (seconds: number): number =>
  Math.max(0, seconds - COUNTDOWN) + 10 ** pace(seconds) - HEAD_START;

export const flash = tellCourse(STAGES, elapsedAt);

/** A thing that the flash gets to. Where bodies of the solar system are follows from the date. */
export interface FlashStop {
  id: string;
  name: string;
  /** What the id belongs to. A shell is a distance all around, with nothing single to point at. */
  kind: 'body' | 'star' | 'place' | 'shell';
  /** Only for shells: distance from the Earth, km. */
  km?: number;
  text: string;
}

const stop = (
  kind: FlashStop['kind'],
  id: string,
  name: string,
  text: string,
  km?: number,
): FlashStop => ({ ...{ kind, id, name, text }, ...(km !== undefined && { km }) });

/** In no fixed order: that of the planets changes with the date. */
export const flashStops: readonly FlashStop[] = [
  stop(
    ...(['body', 'moon', 'Moon'] as const),
    'Mirrors that the Apollo crews left there send laser light back. It needs a little over two and a half seconds there and back.',
  ),
  stop('body', 'venus', 'Venus', 'The planet that comes closest to the Earth.'),
  stop('body', 'mercury', 'Mercury', 'The planet closest to the Sun.'),
  stop(
    ...(['body', 'sun', 'Sun'] as const),
    'The sunlight on your skin made the same trip the other way. We see the Sun as it was over eight minutes ago.',
  ),
  stop(
    ...(['body', 'mars', 'Mars'] as const),
    'Nobody can steer a rover by hand from the Earth. A picture takes this long to arrive, and the next order as long again.',
  ),
  stop('body', 'ceres', 'Ceres', 'The largest body of the asteroid belt.'),
  stop(
    ...(['body', 'jupiter', 'Jupiter'] as const),
    'In 1676 Ole Rømer saw the eclipses of its moon Io come too late when the Earth was far away. That was the first sign that light takes time.',
  ),
  stop(
    'body',
    'saturn',
    'Saturn',
    'When Cassini fell into Saturn in 2017, its last signal needed 83 minutes to us.',
  ),
  stop('body', 'uranus', 'Uranus', 'Only one spacecraft was ever here: Voyager 2, in 1986.'),
  stop('body', 'neptune', 'Neptune', 'The outermost planet. Voyager 2 passed it in 1989.'),
  stop(
    ...(['body', 'pluto', 'Pluto'] as const),
    'When New Horizons flew past in 2015, its signals needed four and a half hours to us.',
  ),
  stop(
    ...(['body', 'voyager-1', 'Voyager 1'] as const),
    'The furthest thing that people have built. In November 2026 it was a whole light-day away for the first time.',
  ),
  stop(
    ...(['shell', 'heliopause', 'Edge of the solar wind'] as const),
    'About here the wind of the Sun meets the gas between the stars. Voyager 1 crossed this edge in 2012, at 121.6 times the distance of the Sun.',
    121.6 * AU_KM,
  ),
  stop(
    ...(['shell', 'oort-inner', 'Oort cloud, inner edge'] as const),
    'Comets with very long orbits seem to come from a cloud all around the Sun. It is thought to begin 2,000 to 5,000 times as far away as the Sun is from us. Nobody has ever seen it.',
    2000 * AU_KM,
  ),
  stop(
    ...(['shell', 'oort-outer', 'Oort cloud, outer edge'] as const),
    'The cloud may reach as far as 100,000 times the distance of the Sun, a good part of the way to the next star.',
    100_000 * AU_KM,
  ),
  stop(
    'star',
    'proxima-centauri',
    'Proxima Centauri',
    'The closest star to the Sun. Three planets have been found or suspected there.',
  ),
  stop(
    'star',
    'alpha-centauri',
    'Alpha Centauri',
    'Two stars like the Sun that circle each other.',
  ),
  stop('star', 'barnards-star', 'Barnard’s Star', 'The star that moves fastest across our sky.'),
  stop('star', 'sirius', 'Sirius', 'The brightest star in our night sky.'),
  stop(
    'star',
    'epsilon-eridani',
    'Epsilon Eridani',
    'One of the two stars at which Frank Drake listened for signals in 1960.',
  ),
  stop('star', 'tau-ceti', 'Tau Ceti', 'The other star of that first search, in 1960.'),
  stop('star', 'vega', 'Vega', 'The first star after the Sun that was photographed, in 1850.'),
  stop(
    'star',
    'trappist-1',
    'TRAPPIST-1',
    'A small red star with seven planets about as large as the Earth.',
  ),
  stop('star', 'bright-regulus', 'Regulus', 'The brightest star of the Lion.'),
  stop(
    'place',
    'pleiades',
    'Pleiades',
    'A cluster of young stars that you can see without a telescope.',
  ),
  stop(
    'star',
    'bright-betelgeuse',
    'Betelgeuse',
    'A giant that will explode one day. If it already had, we would not know yet.',
  ),
  stop('place', 'orion', 'Orion Nebula', 'The closest large star nursery.'),
  stop(
    'place',
    'crab',
    'Crab Nebula',
    'What is left of a star that was seen to explode in 1054. It had really happened thousands of years earlier.',
  ),
  stop(
    'place',
    'galaxy-center',
    'Middle of the Milky Way',
    'A black hole of four million Suns, with stars that race around it. We see it as it was in the last ice age.',
  ),
  stop(
    'place',
    'eso056-115',
    'Large Magellanic Cloud',
    'A small galaxy that circles ours. In 1987 a star was seen to explode there.',
  ),
  stop(
    'place',
    'ngc-224',
    'Andromeda Galaxy',
    'The furthest thing that most people can see without a telescope.',
  ),
  stop('place', 'virgo-cluster', 'Virgo Cluster', 'The nearest large cluster of galaxies.'),
  stop(
    'place',
    'coma-cluster',
    'Coma Cluster',
    'More than a thousand galaxies, held together by their gravity.',
  ),
];

export const FLASH_SOURCES = [
  'Speed of light: exact since 1983, by the definition of the metre',
  'Distances in the solar system: JPL DE440, as everywhere here',
  'Voyager 1 at one light-day in November 2026: NASA Jet Propulsion Laboratory',
  'Size of the Oort cloud: NASA Science, Oort Cloud: Facts',
  'Limit of what light can still reach: from Planck Collaboration 2020, A&A 641, A6. It is 16.6 ± 0.2 billion light-years after arXiv 2507.09322',
];
