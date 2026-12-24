import { TAU } from '@/core/constants.ts';
import { coreClouds, fromRing, onRing, RING } from '@/core/galaxy/core.ts';
import { clouds, threads } from '@/core/math/noise.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** Reach of the volume: how far in and out of the ring [1 on it], and above and below it [pc]. */
export const GAS_VOLUME = { in: 0.2, out: 2.2, over: 36 } as const;
/** Cells along the ring, across it and in height. */
export const GAS_CELLS = [360, 60, 40] as const;
/** Density that fills a cell, in 10,000 Suns per cubic parsec. */
export const FULL_GAS = 0.22;

/**
 * Thin gas between the clouds, in the same unit. All gas there is 30 to 50 million Suns, and the clouds
 * hold a tenth of it.
 */
const THIN = 0.0088;
const bell = (off: number): number => Math.exp(-0.5 * off * off);

/** How ragged a place is: 1 on average. */
const ragged = ([x, y, z]: Readonly<Vec3>, size: number): number => {
  const n = clouds(x / size, y / size, z / size);
  const t = threads(x / size + 5, y / size, z / size);
  return Math.max(0, 0.2 + 2.6 * (n - 0.36)) * (0.55 + 1.7 * t) * 1.35;
};

/** Gas around the centre in the coordinates of the ring, as square roots from 0 to 255. */
export function* drawCoreGas(): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const [around, across, high] = GAS_CELLS;
  const values = new Uint8Array(around * across * high);
  const places = coreClouds.map((cloud) => ({ ...cloud, at: onRing(cloud.place) }));
  for (let k = 0; k < high; k++) {
    const over = ((k + 0.5) / high - 0.5) * 2 * GAS_VOLUME.over;
    for (let j = 0; j < across; j++) {
      const out = GAS_VOLUME.in + ((j + 0.5) / across) * (GAS_VOLUME.out - GAS_VOLUME.in);
      const thin = THIN * bell((out - 1.02) / 0.2) * bell(over / 9);
      const faint = 0.12 * THIN * bell((out - 1) / 0.5) * bell(over / 14);
      for (let i = 0; i < around; i++) {
        const along = ((i + 0.5) / around) * TAU;
        const place = fromRing({ along, out, over });
        let dense = 0;
        for (const { place: middle, mass, radius } of places) {
          const [dx, dy, dz] = place.map((part, axis) => part - middle[axis]);
          const far = (dx * dx + dy * dy + dz * dz) / (radius * radius);
          if (far > 9) continue;
          // The mass of a ball of gas that thins out like a bell, spread over it.
          dense += (mass / (radius ** 3 * 5.6)) * Math.exp(-far / 1.1);
        }
        const loose = thin + faint;
        let gas = loose < 0.0004 ? 0 : loose * ragged(place, 17);
        if (dense > 0.002) gas += dense * (0.35 + 0.65 * ragged(place, 6));
        values[(k * across + j) * around + i] = 255 * Math.sqrt(Math.min(1, gas / FULL_GAS));
      }
    }
    yield;
  }
  return values;
}

/** The box that holds all of it, pc from the centre to each side. */
export const GAS_REACH: Readonly<Vec3> = [
  RING.long * GAS_VOLUME.out * 0.75,
  RING.long * GAS_VOLUME.out,
  GAS_VOLUME.over + RING.height,
];
