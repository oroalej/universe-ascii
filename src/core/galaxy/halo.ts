import streams from '@/core/galaxy/starStreams.json';
import { DEG } from '@/core/constants.ts';
import { createRandom } from '@/core/math/noise.ts';
import { direction } from '@/core/math/frames.ts';
import { length, lerp, scale, type Vec3 } from '@/core/math/vec3.ts';
import { SUN_GALACTIC_RADIUS_KPC } from '@/core/physics/galacticOrbit.ts';

/** A round shell of hot gas, on galactic axes around the centre, kpc. */
export interface GasBubble {
  center: Vec3;
  /** Half its length along its axis, and half its width. */
  long: number;
  wide: number;
  /** Unit vector along the axis. */
  axis: Vec3;
  /** Thickness of the wall, as a share of the size. */
  wall: number;
}

const LEAN = 5 * DEG;
const fermi = (side: 1 | -1): GasBubble => {
  const axis: Vec3 = [0, -Math.sin(LEAN), side * Math.cos(LEAN)];
  return { center: axis.map((part) => 5 * part) as Vec3, axis, long: 5, wide: 3, wall: 0.3 };
};
/**
 * The two bubbles that shine in gamma rays: Miller & Bregman 2016, ApJ 829, 9. They lean 5 degrees
 * towards smaller galactic longitudes.
 */
export const fermiBubbles: readonly GasBubble[] = [fermi(1), fermi(-1)];

const erosita = (side: 1 | -1, wide: number, aside = 0): GasBubble => ({
  ...{ center: [0, aside, side * 7], axis: [0, 0, side] },
  ...{ long: 7, wide, wall: 0.2 },
});
/**
 * The larger ones around them that shine in X-rays: a ball in the north and a slimmer ellipsoid in the
 * south, Predehl et al. 2020, Nature 588, 227. They say that the northern one stands a little aside, but
 * not by how much: 1.2 kpc fits its edges best (own fit). The southern one is within 5 degrees of the
 * edge that Churazov et al. 2026, arXiv 2603.20740, saw in the east. The wall is as thick as they say.
 */
export const xRayBubbles: readonly GasBubble[] = [erosita(1, 7, -1.2), erosita(-1, 4.9)];

/** Clouds in the wind above the centre rise by 330 km/s: Di Teodoro et al. 2018, ApJ 855, 33. Kpc in a million years. */
export const RISE = 330 / 977.79;
/**
 * Cold clouds high in the northern gamma-ray bubble: galactic longitude and latitude, Bordoloi, Fox &
 * Lockman 2025, arXiv 2504.21091. Like them, we take them to be 7.5 kpc from the Sun.
 */
const COLD_CLOUDS = [
  ...([
    [3.59, 28.49],
    [4.06, 30.34],
    [5.12, 27.24],
    [2.66, 25.81],
    [3.21, 25.84],
  ] as const),
  ...([
    [3.69, 25.53],
    [2.79, 26.38],
    [4.75, 27.94],
    [3.46, 27.83],
    [2.67, 29.43],
  ] as const),
  [4.27, 24.79],
] as const;
const CLOUD_DISTANCE = 7.5;
export const coldClouds: readonly Readonly<Vec3>[] = COLD_CLOUDS.map(([longitude, latitude]) => {
  const [x, y, z] = scale([0, 0, 0], direction(longitude, latitude), CLOUD_DISTANCE);
  return [x - SUN_GALACTIC_RADIUS_KPC, y, z];
});
/** They do not last long in the hot gas: they fade within so many millions of years. An example. */
export const CLOUDS_LAST = 8;
/** Where a cloud is some millions of years from today: it flies away from the centre. */
export function risen(place: Readonly<Vec3>, myr: number): Vec3 {
  return scale([0, 0, 0], place, 1 + (RISE * myr) / length(place));
}

/** The stars that a dwarf galaxy or a star cluster has lost along its orbit. */
export interface StarStream {
  name: string;
  /** What it was torn from. */
  from: 'galaxy' | 'cluster' | 'unknown';
  /** Spread of its stars across it, kpc. */
  width: number;
  /** Speed of its stars along it, kpc per million years: negative from its end to its start. */
  speed: number;
  /** Places along it, kpc on galactic axes around the centre. */
  places: readonly Readonly<Vec3>[];
}

const KPC_PER_MYR = 1 / 977.79;
/** Where neither the width nor the speed was measured. */
const USUAL_WIDTH = 0.1;
/** The same stream or a part of it under another name. */
const TWICE = ['Cetus', 'Svol'];
/** Faster than anything the Galaxy can hold: the measured speeds do not fit together. */
const TOO_FAST = 600;
/**
 * What they were torn from. Stars of a dwarf galaxy differ in how much iron they hold, those of a cluster
 * do not: Li et al. 2022, ApJ 928, 30, section 3.2. LMS-1: Malhan et al. 2021, ApJ 920, 51.
 */
const GALAXIES = [
  ...['Sagittarius', 'Orphan-Chenab', 'Cetus-Palca', 'Cetus-New', 'LMS-1'],
  ...['Elqui', 'Indus', 'Jhelum', 'Turranburra'],
];
const CLUSTERS = /^(M\d|NGC|OmegaCen|Pal|300S|AAU|Jet|Phoenix)/;

export const starStreams: readonly StarStream[] = streams
  .filter(({ name }) => !TWICE.includes(name))
  .map(({ name, width, speed, places }) => ({
    name,
    from: GALAXIES.includes(name) ? 'galaxy' : CLUSTERS.test(name) ? 'cluster' : 'unknown',
    width: width ?? USUAL_WIDTH,
    speed: (Math.abs(speed ?? 0) > TOO_FAST ? 0 : (speed ?? 0)) * KPC_PER_MYR,
    places: places as unknown as Vec3[],
  }));

/** Distance along a stream at each of its places, kpc. */
function lengthsOf(places: readonly Readonly<Vec3>[]): number[] {
  const lengths = [0];
  for (let i = 1; i < places.length; i++) {
    const [a, b] = [places[i - 1], places[i]];
    lengths.push(lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return lengths;
}

export const streamLength = ({ places }: StarStream): number => lengthsOf(places).at(-1)!;

/** A smooth way through four places in a row (Catmull and Rom), between the second and the third. */
function through(places: readonly Readonly<Vec3>[], i: number, share: number): Vec3 {
  const at = (k: number) => places[Math.min(places.length - 1, Math.max(0, k))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  return [0, 1, 2].map((k) => {
    const [p, q, r, s] = [a[k], b[k], c[k], d[k]];
    const bend = 2 * p - 5 * q + 4 * r - s + (3 * (q - r) + s - p) * share;
    return q + 0.5 * share * (r - p + share * bend);
  }) as Vec3;
}

/** The same stream as places at equal distances from each other. */
export function evenPlaces({ places }: StarStream, count: number): Vec3[] {
  const lengths = lengthsOf(places);
  const whole = lengths.at(-1)!;
  return Array.from({ length: count }, (_, k) => {
    const at = (whole * k) / (count - 1);
    let i = 0;
    while (i < places.length - 2 && lengths[i + 1] < at) i++;
    return through(places, i, (at - lengths[i]) / (lengths[i + 1] - lengths[i]));
  });
}

/** Example stars of all streams: where along which one they are, and how far off its middle. */
export interface StreamStars {
  /** Share of the stream before the star, and the row of the stream. */
  along: Float32Array;
  /** Kpc from the middle of the stream. */
  off: Float32Array;
  /** Brightness, 0 to 1. */
  light: Float32Array;
}

const STARS = { most: 9000, least: 70, perKpc: 15 };

export function streamStars(): StreamStars {
  const random = createRandom(1975);
  const along: number[] = [];
  const off: number[] = [];
  const light: number[] = [];
  const bell = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  starStreams.forEach((stream, row) => {
    const { most, least, perKpc } = STARS;
    const count = row === 0 ? most : Math.round(least + perKpc * streamLength(stream));
    const width = Math.min(stream.width, 2.5);
    for (let i = 0; i < count; i++) {
      along.push(random(), row);
      off.push(width * bell(), width * bell(), width * bell());
      light.push(0.25 + 0.75 * random() ** 3);
    }
  });
  return {
    along: new Float32Array(along),
    off: new Float32Array(off),
    light: new Float32Array(light),
  };
}

/** A place on a stream, for a share of its length. */
export function onStream(stream: StarStream, share: number): Vec3 {
  const places = evenPlaces(stream, 65);
  const at = Math.min(63.999, Math.max(0, share * 64));
  return lerp([0, 0, 0], places[Math.floor(at)], places[Math.floor(at) + 1], at % 1);
}
