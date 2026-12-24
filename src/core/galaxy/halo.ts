import streams from '@/core/galaxy/starStreams.json';
import { DEG } from '@/core/constants.ts';
import { createRandom } from '@/core/math/noise.ts';
import { lerp, type Vec3 } from '@/core/math/vec3.ts';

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

const erosita = (radius: number, side: 1 | -1): GasBubble => ({
  ...{ center: [0, 0, side * radius], axis: [0, 0, side] },
  ...{ long: radius, wide: radius, wall: 0.16 },
});
/**
 * The larger ones around them that shine in X-rays. North: Predehl et al. 2020, Nature 588, 227.
 * South: Churazov et al. 2026.
 */
export const xRayBubbles: readonly GasBubble[] = [erosita(7, 1), erosita(7.4, -1)];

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
const GALAXIES = ['Sagittarius', 'Orphan-Chenab', 'Cetus-Palca', 'Cetus-New', 'LMS-1'];
const CLUSTERS = /^(M\d|NGC|OmegaCen|Pal)/;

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
