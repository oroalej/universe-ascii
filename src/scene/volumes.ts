import {
  AdditiveBlending,
  Data3DTexture,
  LinearFilter,
  Matrix4,
  RGFormat,
  RepeatWrapping,
  UnsignedByteType,
} from 'three';
import type { Mat3 } from '@/core/math/mat3.ts';
import { createRandom } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** For things that glow and never touch the depth buffer. */
export const OVERLAY = {
  blending: AdditiveBlending,
  transparent: true,
  depthTest: false,
  depthWrite: false,
} as const;

const matrix = new Matrix4();

/** The matrix that turns, scales and moves an object. The next call writes over it. */
export function toMatrix(axes: Mat3, size: number, place: Readonly<Vec3>): Matrix4 {
  const [a, b, c, d, e, f, g, h, i] = axes.map((value) => value * size);
  const [x, y, z] = place;
  return matrix.set(a, b, c, x, d, e, f, y, g, h, i, z, 0, 0, 0, 1);
}

/** Time for working on a volume or a map in one frame: milliseconds, or a share of a slow frame. */
const BUDGET = { least: 8, share: 0.5 };

/** Works generators off a bit in every frame, so that the camera keeps moving meanwhile. */
export class Workshop {
  private readonly queue: {
    work: Generator<void, unknown, void>;
    done: (result: never) => void;
  }[] = [];

  add<T>(work: Generator<void, T, void>, done: (result: T) => void): void {
    this.queue.push({ work, done });
  }

  run(frameSeconds: number): void {
    const end = performance.now() + Math.max(BUDGET.least, BUDGET.share * frameSeconds * 1000);
    while (this.queue.length > 0 && performance.now() < end) {
      const { work, done } = this.queue[0];
      const step = work.next();
      if (!step.done) continue;
      this.queue.shift();
      done(step.value as never);
    }
  }
}

const GRAIN_SIZE = 64;

/** Smooth noise from 0 to 1 that repeats after `size` cells, with hills `size / period` cells wide. */
function repeatingNoise(size: number, period: number, random: () => number): Float32Array {
  const hills = Float32Array.from({ length: period ** 3 }, random);
  const cells = Array.from({ length: size }, (_, i) => {
    const at = (i * period) / size;
    const low = Math.floor(at);
    const t = at - low;
    return { low, high: (low + 1) % period, share: t * t * (3 - 2 * t) };
  });
  const values = new Float32Array(size ** 3);
  let i = 0;
  for (const z of cells) {
    for (const y of cells) {
      const corner = (row: number, layer: number) => (layer * period + row) * period;
      const [a, b] = [corner(y.low, z.low), corner(y.high, z.low)];
      const [c, d] = [corner(y.low, z.high), corner(y.high, z.high)];
      for (const x of cells) {
        const along = (at: number) =>
          hills[at + x.low] * (1 - x.share) + hills[at + x.high] * x.share;
        const near = along(a) * (1 - y.share) + along(b) * y.share;
        const far = along(c) * (1 - y.share) + along(d) * y.share;
        values[i++] = near * (1 - z.share) + far * z.share;
      }
    }
  }
  return values;
}

/**
 * Noise that repeats without a seam, for detail below the size of the cells of a volume: thin threads in
 * red, and clouds in green.
 */
export function createGrain(): Data3DTexture {
  const random = createRandom(611);
  const size = GRAIN_SIZE;
  const [a, b, c, d, e] = [4, 4, 8, 8, 16].map((period) => repeatingNoise(size, period, random));
  const fold = (value: number) => Math.max(0, 1 - 5.5 * Math.abs(value - 0.5)) ** 1.5;
  const values = new Uint8Array(size ** 3 * 2);
  for (let i = 0; i < size ** 3; i++) {
    // Two folded sheets meet in a thread.
    const [first, second] = [0.75 * a[i] + 0.25 * d[i], 0.75 * b[i] + 0.25 * c[i]].map(fold);
    values[2 * i] = Math.round(255 * Math.min(1, 1.15 * first * second + 0.12 * first));
    const cloud = 0.55 * a[i] + 0.29 * c[i] + 0.16 * e[i];
    values[2 * i + 1] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + 1.5 * (cloud - 0.5))));
  }
  const texture = new Data3DTexture(values, size, size, size);
  texture.format = RGFormat;
  texture.type = UnsignedByteType;
  texture.unpackAlignment = 1;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.wrapR = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
