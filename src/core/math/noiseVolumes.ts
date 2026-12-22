import { createRandom } from '@/core/math/noise.ts';

/** Cells along each side of both volumes. They repeat without a seam. */
export const NOISE_SIZE = 64;

/** For every cell: the lattice points on both sides of it, and how far it is from one to the other. */
const stepsOf = (points: number) =>
  Array.from({ length: NOISE_SIZE }, (_, i) => {
    const at = (i * points) / NOISE_SIZE;
    const low = Math.floor(at);
    const t = at - low;
    return { low, high: (low + 1) % points, share: t * t * (3 - 2 * t) };
  });

/** Smooth hills between random values on a lattice, handed over cell by cell. */
function hillsBetween(
  random: Float32Array,
  points: number,
  take: (index: number, height: number) => void,
): void {
  const steps = stepsOf(points);
  let index = 0;
  for (const z of steps) {
    for (const y of steps) {
      const a = (z.low * points + y.low) * points;
      const b = (z.low * points + y.high) * points;
      const c = (z.high * points + y.low) * points;
      const d = (z.high * points + y.high) * points;
      for (const x of steps) {
        const [left, right] = [1 - x.share, x.share];
        const near =
          (random[a + x.low] * left + random[a + x.high] * right) * (1 - y.share) +
          (random[b + x.low] * left + random[b + x.high] * right) * y.share;
        const far =
          (random[c + x.low] * left + random[c + x.high] * right) * (1 - y.share) +
          (random[d + x.low] * left + random[d + x.high] * right) * y.share;
        take(index++, near * (1 - z.share) + far * z.share);
      }
    }
  }
}

/** Random numbers on a lattice, the same on every visit. */
const lattice = (points: number, random: () => number): Float32Array =>
  Float32Array.from({ length: points ** 3 }, random);

/** Lattice points across the volume for each layer of noise. */
const LAYERS = [4, 8, 16, 32];
/** Bubbles across the volume. */
const BUBBLES = 8;

/** For each place, how much closer the nearest of some scattered points is than the next one, and a number for it. */
function addBubbles(data: Uint8Array): void {
  const scatter = [1, 2, 3].map((seed) => lattice(BUBBLES, createRandom(200 + seed)));
  const own = lattice(BUBBLES, createRandom(300));
  const width = NOISE_SIZE / BUBBLES;
  let index = 0;
  for (let z = 0; z < NOISE_SIZE; z++) {
    for (let y = 0; y < NOISE_SIZE; y++) {
      for (let x = 0; x < NOISE_SIZE; x++) {
        const [atX, atY, atZ] = [x / width, y / width, z / width];
        const [cellX, cellY, cellZ] = [Math.floor(atX), Math.floor(atY), Math.floor(atZ)];
        let nearest = 9;
        let next = 9;
        let number = 0;
        for (let k = cellZ - 1; k <= cellZ + 1; k++) {
          const layer = ((k + BUBBLES) % BUBBLES) * BUBBLES;
          for (let j = cellY - 1; j <= cellY + 1; j++) {
            const row = (layer + ((j + BUBBLES) % BUBBLES)) * BUBBLES;
            for (let i = cellX - 1; i <= cellX + 1; i++) {
              const id = row + ((i + BUBBLES) % BUBBLES);
              const dx = i + scatter[0][id] - atX;
              const dy = j + scatter[1][id] - atY;
              const dz = k + scatter[2][id] - atZ;
              const far = dx * dx + dy * dy + dz * dz;
              if (far < nearest) {
                next = nearest;
                nearest = far;
                number = own[id];
              } else if (far < next) next = far;
            }
          }
        }
        data[4 * index + 2] = 255 * Math.min(1, Math.sqrt(next) - Math.sqrt(nearest));
        data[4 * index + 3] = 255 * number;
        index++;
      }
    }
  }
}

/**
 * Clouds in red, thin threads in green, the distance from the edge of a bubble in blue and a number for each
 * bubble in alpha, all from 0 to 255.
 */
export function* drawNoise(): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const clouds = new Float32Array(NOISE_SIZE ** 3);
  const threads = new Float32Array(NOISE_SIZE ** 3);
  for (const [i, points] of LAYERS.entries()) {
    const weight = 0.5 ** (i + 1);
    hillsBetween(lattice(points, createRandom(11 + i)), points, (at, height) => {
      clouds[at] += weight * height;
    });
    yield;
    hillsBetween(lattice(points, createRandom(101 + i)), points, (at, height) => {
      threads[at] += weight * (1 - Math.abs(2 * height - 1)) ** 2;
    });
    yield;
  }
  const data = new Uint8Array(4 * NOISE_SIZE ** 3);
  addBubbles(data);
  for (let i = 0; i < NOISE_SIZE ** 3; i++) {
    data[4 * i] = 255 * clouds[i];
    data[4 * i + 1] = 255 * threads[i];
  }
  return data;
}

/** Thin threads in red and clouds in green, for detail below the size of the cells of a nebula. */
export function* drawGrain(): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const random = createRandom(611);
  const layers: Float32Array[] = [];
  for (const points of [4, 4, 8, 8, 16]) {
    const values = new Float32Array(NOISE_SIZE ** 3);
    hillsBetween(lattice(points, random), points, (at, height) => {
      values[at] = height;
    });
    layers.push(values);
    yield;
  }
  const [a, b, c, d, e] = layers;
  const fold = (value: number) => Math.max(0, 1 - 5.5 * Math.abs(value - 0.5)) ** 1.5;
  const values = new Uint8Array(NOISE_SIZE ** 3 * 2);
  for (let i = 0; i < NOISE_SIZE ** 3; i++) {
    // Two folded sheets meet in a thread.
    const [first, second] = [fold(0.75 * a[i] + 0.25 * d[i]), fold(0.75 * b[i] + 0.25 * c[i])];
    values[2 * i] = Math.round(255 * Math.min(1, 1.15 * first * second + 0.12 * first));
    const cloud = 0.55 * a[i] + 0.29 * c[i] + 0.16 * e[i];
    values[2 * i + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + 1.5 * (cloud - 0.5))));
  }
  return values;
}

/** Random numbers for `quickNoiseGlsl`, one in each cell. */
export const drawRandom = (): Float32Array => lattice(NOISE_SIZE, createRandom(47));
