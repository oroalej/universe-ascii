import { TAU } from '@/core/constants.ts';
import { ClusterOrbits, globularClusters } from '@/core/galaxy/globularClusters.ts';
import {
  bobRate,
  LIFETIMES,
  orbitRate,
  type SPREAD,
  swingRate,
  swingSize,
  TURNING,
  turned,
} from '@/core/galaxy/rotation.ts';
import {
  type BarMap,
  barDensity,
  DISC,
  fromBar,
  type GalaxyMap,
  placeAt,
  starFormingRegions,
  warpAt,
} from '@/core/galaxy/structure.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/**
 * Points for the Milky Way, on the axes of `structure.ts`: measured regions and clusters at their
 * real places, and between them example stars that are spread like the measured disc and bar.
 */
export interface MilkyWayPoints {
  /** x, y, z per point, kpc. */
  positions: Float32Array;
  /** Red, green, blue per point, already scaled by brightness. */
  colors: Float32Array;
  /** Width in samples of the picture. */
  sizes: Float32Array;
}

/** Small seeded generator (mulberry32), so the Galaxy looks the same on every visit. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Color = readonly [number, number, number];
const YOUNG: Color = [0.55, 0.75, 1];
const WHITE: Color = [0.95, 0.95, 1];
const NEBULA: Color = [1, 0.34, 0.5];
const DISC_STAR: Color = [1, 0.86, 0.68];
const OLD: Color = [1, 0.74, 0.42];
const CLUSTER: Color = [1, 0.83, 0.5];

/** Example stars of each kind. */
const COUNT = { young: 2600, nebula: 350, thin: 500, thick: 900, bar: 2200 };

/** Smooth step from 0 to 1. */
const ease = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Share of its life over which a star lights up, and at which it begins to fade. */
const LIFE = { lit: 0.12, fades: 0.6 };
const lightAt = (age: number): number => ease(0, LIFE.lit, age) * (1 - ease(LIFE.fades, 1, age));

/** Middle of the disc at a place, `warp` radians after today. */
const middle = (x: number, y: number, warp: number): number =>
  warpAt(Math.hypot(x, y), Math.atan2(y, -x), warp);

/** Moves some of the points to where they are at a time in millions of years from today. */
type Mover = (myr: number, positions: Float32Array, light: Float32Array) => void;

/**
 * Young stars and glowing clouds. They are born in an arm, go around at the speed of their own circle,
 * and are gone before they get far from it. Then others are born at the same place in the arm.
 * `first` is the index of the first point.
 */
function shortLived(
  first: number,
  places: readonly Vec3[],
  lifetime: number,
  random: () => number,
): Mover {
  const stars = places.map(([x, y, z]) => {
    const life = lifetime * (0.6 + 0.8 * random());
    return {
      ...{ x, y, life, height: z - middle(x, y, 0) },
      // Everything that shows today is fully lit today.
      age: LIFE.lit + (LIFE.fades - LIFE.lit) * random(),
      ahead: (orbitRate(Math.hypot(x, y)) - TURNING.arms) * life,
    };
  });
  return (myr, positions, light) =>
    stars.forEach(({ x, y, height, life, age, ahead }, i) => {
      const lives = age + myr / life;
      const now = lives - Math.floor(lives);
      const [u, v] = turned(x, y, TURNING.arms * myr + ahead * (now - age));
      positions[(first + i) * 3] = u;
      positions[(first + i) * 3 + 1] = v;
      positions[(first + i) * 3 + 2] = height + middle(u, v, TURNING.warp * myr);
      light[first + i] = lightAt(now);
    });
}

/**
 * Old stars of the disc, each on an orbit of its own that swings in and out around a circle and bobs
 * up and down (epicycles: Binney & Tremaine 2008, section 3.2.3). `rise` is how high it gets.
 */
function longLived(
  first: number,
  places: readonly (readonly [x: number, y: number, rise: number])[],
  layer: keyof typeof DISC & keyof typeof SPREAD,
  random: () => number,
): Mover {
  const stars = places.map(([x, y, rise]) => {
    const radius = Math.hypot(x, y);
    const usual = swingSize(radius, layer) * Math.sqrt(-2 * Math.log(1 - random()));
    // Larger swings are no longer the simple loops that this describes.
    const swing = Math.min(usual, 0.3 * radius);
    const phase = TAU * random();
    const circle = radius + swing * Math.cos(phase);
    const [rate, swingsAt] = [orbitRate(circle), swingRate(circle)];
    const sway = (2 * rate * swing) / (swingsAt * circle);
    return {
      ...{ circle, swing, phase, rate, swingsAt, sway, rise },
      azimuth: Math.atan2(y, -x) - sway * Math.sin(phase),
      bobsAt: bobRate(circle, rise),
      bob: TAU * random(),
    };
  });
  return (myr, positions) =>
    stars.forEach((star, i) => {
      const phase = star.phase + star.swingsAt * myr;
      const azimuth = star.azimuth + star.rate * myr + star.sway * Math.sin(phase);
      const [x, y] = placeAt(star.circle - star.swing * Math.cos(phase), azimuth);
      const height = star.rise * Math.cos(star.bob + star.bobsAt * myr);
      positions[(first + i) * 3] = x;
      positions[(first + i) * 3 + 1] = y;
      positions[(first + i) * 3 + 2] = height + middle(x, y, TURNING.warp * myr);
    });
}

/** Stars of the bar, which carry its shape around. */
const inBar =
  (first: number, places: readonly Vec3[]): Mover =>
  (myr, positions) =>
    places.forEach(([x, y, z], i) => {
      const [u, v] = turned(x, y, TURNING.bar * myr);
      positions.set([u, v, z], (first + i) * 3);
    });

export interface MilkyWay extends MilkyWayPoints {
  /** Brightness of each point now, 0 to 1. */
  light: Float32Array;
  /** Puts every point where it is at a time in millions of years from today. */
  moveTo: (myr: number) => void;
}

export function createMilkyWay(map: GalaxyMap, bar: BarMap): MilkyWay {
  const random = createRandom(8178);
  /** Distance from the middle of a layer that thins out exponentially. */
  const layer = (height: number) => -height * Math.log(1 - 0.995 * random());
  const side = () => (random() < 0.5 ? 1 : -1);
  const colors: number[] = [];
  const sizes: number[] = [];
  const movers: Mover[] = [];
  const add = (count: number, look: () => [color: Color, light: number, size?: number]): number => {
    const first = sizes.length;
    for (let i = 0; i < count; i++) {
      const [[r, g, b], light, size = 1] = look();
      colors.push(r * light, g * light, b * light);
      sizes.push(size);
    }
    return first;
  };

  /** Picks places as often as a layer of the map is dense. */
  const spread = (channel: number, count: number): [x: number, y: number][] => {
    const sums = new Float64Array(map.size * map.size);
    let sum = 0;
    for (let i = 0; i < sums.length; i++) sums[i] = sum += map.values[i * 4 + channel];
    return Array.from({ length: count }, () => {
      const wanted = random() * sum;
      let [low, high] = [0, sums.length - 1];
      while (low < high) {
        const half = (low + high) >> 1;
        if (sums[half] < wanted) low = half + 1;
        else high = half;
      }
      const cell = (2 * map.reach) / map.size;
      return [
        ((low % map.size) + random()) * cell - map.reach,
        (Math.floor(low / map.size) + random()) * cell - map.reach,
      ];
    });
  };
  const inArms = (channel: number, count: number, height: number): Vec3[] =>
    spread(channel, count).map(([x, y]) => [x, y, middle(x, y, 0) + side() * layer(height)]);

  const young = add(COUNT.young, () => [
    random() < 0.35 ? WHITE : YOUNG,
    0.35 + 1.1 * random() ** 4,
  ]);
  const youngPlaces = inArms(1, COUNT.young, DISC.young.height);
  movers.push(shortLived(young, youngPlaces, LIFETIMES.young, random));
  const nebulas = add(COUNT.nebula, () => [NEBULA, 0.5 + 0.5 * random()]);
  movers.push(shortLived(nebulas, inArms(2, COUNT.nebula, 0.05), LIFETIMES.nebula, random));
  const regions = add(starFormingRegions.length, () => [NEBULA, 1.5, 2]);
  movers.push(shortLived(regions, starFormingRegions, LIFETIMES.nebula, random));

  for (const kind of ['thin', 'thick'] as const) {
    const first = add(COUNT[kind], () => [
      DISC_STAR,
      kind === 'thin' ? 0.2 + 0.4 * random() ** 3 : 0.15 + 0.25 * random(),
    ]);
    // On average a star is at two thirds of the height that it reaches.
    const places = spread(0, COUNT[kind]).map(
      ([x, y]) => [x, y, 1.5 * layer(DISC[kind].height)] as const,
    );
    movers.push(longLived(first, places, kind, random));
  }

  const barPlaces: Vec3[] = [];
  while (barPlaces.length < COUNT.bar) {
    // The faint outer parts get more stars than their share, or nearly all would be in the middle.
    const [along, across, z] = bar.reach.map((reach) => reach * (2 * random() - 1));
    if (random() > Math.sqrt(barDensity(along, across, z) / 0.7)) continue;
    barPlaces.push([...fromBar(along, across), z]);
  }
  movers.push(
    inBar(
      add(COUNT.bar, () => [OLD, 0.25 + 0.35 * random()]),
      barPlaces,
    ),
  );

  const clusters = add(globularClusters.length, () => [CLUSTER, 1.25, 2]);
  const orbits = new ClusterOrbits();
  movers.push((myr, positions) => orbits.moveTo(myr, positions, clusters * 3));

  const positions = new Float32Array(colors.length);
  const light = new Float32Array(sizes.length).fill(1);
  const moveTo = (myr: number) => movers.forEach((move) => move(myr, positions, light));
  moveTo(0);
  return {
    ...{ positions, light, moveTo },
    colors: new Float32Array(colors),
    sizes: new Float32Array(sizes),
  };
}

/** Example stars around the black hole, parsecs from it on any axes. */
const CROWD = { count: 2600, from: 0.15, to: 90 };

/**
 * The crowd of stars at the centre: as many for each doubling of the distance, so that there is
 * something to pass at every zoom. The real number of stars grows faster with the distance.
 */
export function createCrowd(): MilkyWayPoints {
  const random = createRandom(4297);
  const { count, from, to } = CROWD;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const radius = from * (to / from) ** random();
    const height = 2 * random() - 1;
    const turn = TAU * random();
    const flat = Math.sqrt(1 - height * height) * radius;
    positions.set([flat * Math.cos(turn), flat * Math.sin(turn), height * radius], i * 3);
    const light = 0.25 + 0.9 * random() ** 3;
    // Young stars are found in the innermost half parsec only.
    const color = radius < 0.5 && random() < 0.6 ? YOUNG : random() < 0.3 ? DISC_STAR : OLD;
    colors.set(
      color.map((part) => part * light),
      i * 3,
    );
    sizes[i] = random() < 0.12 ? 3 : 2;
  }
  return { positions, colors, sizes };
}
