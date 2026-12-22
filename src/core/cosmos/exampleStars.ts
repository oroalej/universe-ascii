import { MAP_REACH } from '@/core/cosmos/galaxyMaps.ts';
import { createRandom, randomDirection } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Points whose places are made up, spread like the measured light. */
export interface ExampleStars {
  /** x, y, z per point. */
  positions: Float32Array;
  /** Red, green, blue per point, already scaled by brightness. */
  colors: Float32Array;
  /** Width in samples of the picture. */
  sizes: Float32Array;
}

type Color = Readonly<Vec3>;
const BLUE: Color = [0.55, 0.75, 1.15];
const WHITE: Color = [0.95, 0.95, 1];
const GOLD: Color = [1, 0.8, 0.52];
const ORANGE: Color = [1.05, 0.6, 0.3];
const PINK: Color = [1.1, 0.34, 0.5];

class Collector {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly sizes: number[] = [];

  add(place: Readonly<Vec3>, color: Color, light: number, size = 1): void {
    this.positions.push(...place);
    this.colors.push(color[0] * light, color[1] * light, color[2] * light);
    this.sizes.push(size);
  }

  get stars(): ExampleStars {
    return {
      positions: new Float32Array(this.positions),
      colors: new Float32Array(this.colors),
      sizes: new Float32Array(this.sizes),
    };
  }
}

/** Distance from the middle of a ball of stars: Plummer 1911, for a random share of the mass. */
const plummer = (core: number, share: number): number =>
  core / Math.sqrt(Math.max(1e-6, share ** (-2 / 3) - 1));

/**
 * Stars of a star cluster, parsecs from its middle. Loose ones are young and blue with a few red giants;
 * balls of old stars are golden.
 */
export function clusterStars(radius: number, globular: boolean, seed: number): ExampleStars {
  const random = createRandom(seed);
  const out = new Collector();
  const count = globular ? 5200 : 260;
  // Half of the stars are within 1.3 cores.
  const core = radius * (globular ? 0.14 : 0.42);
  for (let i = 0; i < count; i++) {
    const far = plummer(core, 0.96 * random());
    const [x, y, z] = randomDirection(random);
    const bright = random() ** (globular ? 5 : 3);
    const pick = random();
    const color = globular
      ? pick < 0.72
        ? GOLD
        : pick < 0.9
          ? WHITE
          : pick < 0.95
            ? BLUE
            : ORANGE
      : pick < 0.62
        ? BLUE
        : pick < 0.94
          ? WHITE
          : ORANGE;
    const size = globular ? (bright > 0.75 ? 2 : 1) : 1 + 4 * bright;
    out.add([x * far, y * far, z * far], color, 0.35 + 1.2 * bright, size);
  }
  return out.stars;
}

/**
 * Stars, nurseries and old star clusters of another galaxy, in its radii on its own axes. Round galaxies
 * have no map of a disc.
 */
export function galaxyStars(
  map: Uint8Array | null,
  size: number,
  bulge: { light: number; radius: number },
  seed: number,
): ExampleStars {
  const random = createRandom(seed);
  const out = new Collector();
  const layer = (height: number) =>
    -height * Math.log(1 - 0.99 * random()) * Math.sign(random() - 0.5);
  const spread = (
    channel: number,
    count: number,
    height: number,
    color: () => Color,
    light: number,
  ) => {
    if (!map) return;
    const sums = new Float64Array(size * size);
    let sum = 0;
    // The map holds square roots.
    for (let i = 0; i < sums.length; i++) sums[i] = sum += map[i * 4 + channel] ** 2;
    if (sum === 0) return;
    for (let n = 0; n < count; n++) {
      const wanted = random() * sum;
      let [low, high] = [0, sums.length - 1];
      while (low < high) {
        const middle = (low + high) >> 1;
        if (sums[middle] < wanted) low = middle + 1;
        else high = middle;
      }
      const cell = (2 * MAP_REACH) / size;
      const x = ((low % size) + random()) * cell - MAP_REACH;
      const y = (Math.floor(low / size) + random()) * cell - MAP_REACH;
      out.add([x, y, layer(height)], color(), light * (0.3 + 1.1 * random() ** 4));
    }
  };
  spread(1, 1700, 0.006, () => (random() < 0.3 ? WHITE : BLUE), 1);
  spread(2, 420, 0.004, () => PINK, 1.1);
  spread(0, 900, 0.03, () => GOLD, 0.5);
  // Old star clusters surround every large galaxy.
  const halo = Math.round(50 + (map ? 60 : 160) * bulge.light);
  for (let i = 0; i < halo; i++) {
    const far = Math.min(1.5, plummer(0.1 + 2 * bulge.radius, 0.93 * random()));
    const [x, y, z] = randomDirection(random);
    out.add([x * far, y * far, z * far * 0.85], GOLD, 0.35 + 0.5 * random());
  }
  return out.stars;
}

/** Young stars around a middle, parsecs. */
export function youngStars(count: number, radius: number, middle: Readonly<Vec3>): ExampleStars {
  const random = createRandom(count);
  const out = new Collector();
  for (let i = 0; i < count; i++) {
    const far = plummer(radius * 0.6, 0.9 * random());
    const [x, y, z] = randomDirection(random);
    const bright = random() ** 4;
    out.add(
      [middle[0] + x * far, middle[1] + y * far, middle[2] + z * far],
      random() < 0.7 ? BLUE : WHITE,
      0.45 + 1.1 * bright,
      bright > 0.6 ? 2.5 : 1.2,
    );
  }
  return out.stars;
}

/**
 * Between the galaxies that are listed and the edge there are far more than anybody has counted. These
 * examples are spread evenly inside a sphere, and get redder and dimmer with the distance from us.
 */
export function distantGalaxies(from: number, to: number, count: number): ExampleStars {
  const random = createRandom(1090);
  const out = new Collector();
  for (let i = 0; i < count; i++) {
    const far = (from ** 3 + (to ** 3 - from ** 3) * random()) ** (1 / 3);
    const [x, y, z] = randomDirection(random);
    const age = far / to;
    const color: Color = [0.75 + 0.25 * age, 0.72 - 0.34 * age, 1 - 0.72 * age];
    out.add([x * far, y * far, z * far], color, (0.2 + 0.35 * random()) * (1.1 - 0.5 * age));
  }
  return out.stars;
}

/** Rich clusters of galaxies in a supercluster, strung along a few bent threads. */
export function superclusterDots(
  clusters: number,
  radius: number,
  middle: Readonly<Vec3>,
  seed: number,
): ExampleStars {
  const random = createRandom(seed);
  const out = new Collector();
  let at: Vec3 = [0, 0, 0];
  let heading = randomDirection(random);
  for (let i = 0; i < clusters; i++) {
    const turn = randomDirection(random);
    heading = heading.map((v, k) => 0.7 * v + 0.6 * turn[k]) as Vec3;
    const next = at.map((v, k) => 0.8 * (v + heading[k] * radius * 0.42)) as Vec3;
    for (let n = 0; n < 34; n++) {
      // Some galaxies sit in the cluster, the others on the bridge to the next one.
      const share = random() < 0.55 ? 0 : random();
      const loose = radius * (share === 0 ? 0.035 : 0.07) * Math.sqrt(-2 * Math.log(1 - random()));
      const aside = randomDirection(random);
      const place = at.map(
        (v, k) => middle[k] + v + (next[k] - v) * share + aside[k] * loose,
      ) as Vec3;
      out.add(place, random() < 0.7 ? GOLD : BLUE, share === 0 ? 0.75 : 0.4, share === 0 ? 1.6 : 1);
    }
    at = i % 5 === 4 ? [0, 0, 0] : next;
  }
  return out.stars;
}

/** Puts several lists into one. */
export function together(lists: readonly ExampleStars[]): ExampleStars {
  const join = (pick: (stars: ExampleStars) => Float32Array): Float32Array => {
    const all = new Float32Array(lists.reduce((sum, stars) => sum + pick(stars).length, 0));
    let at = 0;
    for (const stars of lists) {
      all.set(pick(stars), at);
      at += pick(stars).length;
    }
    return all;
  };
  return {
    positions: join((stars) => stars.positions),
    colors: join((stars) => stars.colors),
    sizes: join((stars) => stars.sizes),
  };
}
