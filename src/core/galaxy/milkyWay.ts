import { TAU } from '@/core/constants.ts';
import {
  type BarMap,
  barDensity,
  BAR_ANGLE,
  DISC,
  type GalaxyMap,
  globularClusters,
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

export function createMilkyWay(map: GalaxyMap, bar: BarMap): MilkyWayPoints {
  const random = createRandom(8178);
  /** Distance from the middle of a layer that thins out exponentially. */
  const layer = (height: number) =>
    -height * Math.log(1 - 0.995 * random()) * (random() < 0.5 ? 1 : -1);
  const positions: number[] = [];
  const colors: number[] = [];
  const sizes: number[] = [];
  const add = ([x, y, z]: Readonly<Vec3>, [r, g, b]: Color, light: number, size = 1) => {
    positions.push(x, y, z);
    colors.push(r * light, g * light, b * light);
    sizes.push(size);
  };

  /** Picks places as often as a layer of the map is dense. */
  const spread = (channel: number, count: number, place: (x: number, y: number) => void) => {
    const sums = new Float64Array(map.size * map.size);
    let sum = 0;
    for (let i = 0; i < sums.length; i++) sums[i] = sum += map.values[i * 4 + channel];
    for (let n = 0; n < count; n++) {
      const wanted = random() * sum;
      let [low, high] = [0, sums.length - 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (sums[middle] < wanted) low = middle + 1;
        else high = middle;
      }
      const cell = (2 * map.reach) / map.size;
      place(
        ((low % map.size) + random()) * cell - map.reach,
        (Math.floor(low / map.size) + random()) * cell - map.reach,
      );
    }
  };
  const inDisc = (x: number, y: number, height: number): Vec3 => [
    x,
    y,
    warpAt(Math.hypot(x, y), Math.atan2(y, -x)) + layer(height),
  ];
  spread(1, COUNT.young, (x, y) =>
    add(
      inDisc(x, y, DISC.young.height),
      random() < 0.35 ? WHITE : YOUNG,
      0.35 + 1.1 * random() ** 4,
    ),
  );
  spread(2, COUNT.nebula, (x, y) => add(inDisc(x, y, 0.05), NEBULA, 0.5 + 0.5 * random()));
  spread(0, COUNT.thin, (x, y) =>
    add(inDisc(x, y, DISC.thin.height), DISC_STAR, 0.2 + 0.4 * random() ** 3),
  );
  spread(0, COUNT.thick, (x, y) =>
    add(inDisc(x, y, DISC.thick.height), DISC_STAR, 0.15 + 0.25 * random()),
  );

  const [cos, sin] = [Math.cos(BAR_ANGLE), Math.sin(BAR_ANGLE)];
  for (let i = 0; i < COUNT.bar;) {
    // The faint outer parts get more stars than their share, or nearly all would be in the middle.
    const [x, y, z] = bar.reach.map((reach) => reach * (2 * random() - 1));
    if (random() > Math.sqrt(barDensity(x, y, z) / 0.7)) continue;
    add([-x * cos + y * sin, x * sin + y * cos, z], OLD, 0.25 + 0.35 * random());
    i++;
  }

  for (const place of starFormingRegions) add(place, NEBULA, 1.5, 2);
  for (const { position } of globularClusters) add(position, CLUSTER, 1.25, 2);
  return {
    positions: new Float32Array(positions),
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
