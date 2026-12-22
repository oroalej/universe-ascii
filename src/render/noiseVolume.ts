import { Data3DTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

const SIZE = 64;
/** Lattice points across the volume for each layer of noise. The volume repeats without a seam. */
const LAYERS = [4, 8, 16, 32];

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Random numbers on a lattice, the same on every visit (mulberry32). */
function lattice(points: number, seed: number): Float32Array {
  let state = seed;
  return Float32Array.from({ length: points ** 3 }, () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  });
}

function addLayer(out: Float32Array, points: number, seed: number, shape: (v: number) => number) {
  const random = lattice(points, seed);
  const steps = Array.from({ length: SIZE }, (_, i) => {
    const at = (i * points) / SIZE;
    const low = Math.floor(at);
    return { low, high: (low + 1) % points, t: smooth(at - low) };
  });
  let index = 0;
  for (const z of steps) {
    for (const y of steps) {
      const rows = [
        (z.low * points + y.low) * points,
        (z.low * points + y.high) * points,
        (z.high * points + y.low) * points,
        (z.high * points + y.high) * points,
      ];
      for (const x of steps) {
        const [a, b, c, d] = rows.map(
          (row) => random[row + x.low] * (1 - x.t) + random[row + x.high] * x.t,
        );
        const near = a * (1 - y.t) + b * y.t;
        const far = c * (1 - y.t) + d * y.t;
        out[index++] += shape(near * (1 - z.t) + far * z.t);
      }
    }
  }
}

/** Bubbles across the volume. */
const BUBBLES = 8;

/** For each place, how much closer the nearest of some scattered points is than the next one, and a number for it. */
function addBubbles(data: Uint8Array): void {
  const scatter = [1, 2, 3].map((seed) => lattice(BUBBLES, 200 + seed));
  const own = lattice(BUBBLES, 300);
  const wrap = (i: number) => (i + BUBBLES) % BUBBLES;
  const width = SIZE / BUBBLES;
  let index = 0;
  for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const at = [x / width, y / width, z / width];
        const cell = at.map(Math.floor);
        let [nearest, next, number] = [9, 9, 0];
        for (let k = cell[2] - 1; k <= cell[2] + 1; k++) {
          for (let j = cell[1] - 1; j <= cell[1] + 1; j++) {
            for (let i = cell[0] - 1; i <= cell[0] + 1; i++) {
              const id = (wrap(k) * BUBBLES + wrap(j)) * BUBBLES + wrap(i);
              const dx = i + scatter[0][id] - at[0];
              const dy = j + scatter[1][id] - at[1];
              const dz = k + scatter[2][id] - at[2];
              const far = dx * dx + dy * dy + dz * dz;
              if (far < nearest) [nearest, next, number] = [far, nearest, own[id]];
              else if (far < next) next = far;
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

let volume: Data3DTexture | null = null;

/**
 * Clouds in red, thin threads in green, the distance from the edge of a bubble in blue and a number for each
 * bubble in alpha, all from 0 to 1. Looking them up takes a graphics card far less time than working them
 * out for every pixel or at every step along a line of sight.
 */
export function noiseVolume(): Data3DTexture {
  if (volume) return volume;
  const clouds = new Float32Array(SIZE ** 3);
  const threads = new Float32Array(SIZE ** 3);
  LAYERS.forEach((points, i) => {
    const weight = 0.5 ** (i + 1);
    addLayer(clouds, points, 11 + i, (v) => weight * v);
    addLayer(threads, points, 101 + i, (v) => weight * (1 - Math.abs(2 * v - 1)) ** 2);
  });
  const data = new Uint8Array(4 * SIZE ** 3);
  addBubbles(data);
  for (let i = 0; i < SIZE ** 3; i++) {
    data[4 * i] = 255 * clouds[i];
    data[4 * i + 1] = 255 * threads[i];
  }
  volume = new Data3DTexture(data, SIZE, SIZE, SIZE);
  Object.assign(volume, {
    format: RGBAFormat,
    type: UnsignedByteType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    wrapR: RepeatWrapping,
    unpackAlignment: 1,
    needsUpdate: true,
  });
  return volume;
}
