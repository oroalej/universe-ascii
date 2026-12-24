import { TAU } from '@/core/constants.ts';
import cloudData from '@/core/galaxy/nearClouds.json';
import waveData from '@/core/galaxy/radcliffeWave.json';
import { chanceAt, clouds, threads } from '@/core/math/noise.ts';
import { distance, type Vec3 } from '@/core/math/vec3.ts';

/**
 * Gas and dust around the Sun: parsecs from the Sun on galactic axes, with x towards the centre of the
 * Galaxy, y along its rotation and z to the north galactic pole.
 */

/** A cloud whose distance was measured from the stars that it dims. */
export interface NearCloud {
  name: string;
  place: Vec3;
}
/** Zucker et al. 2020, A&A 633, A51, table A.1: distances to 5% for the closest ones. */
export const nearClouds: readonly NearCloud[] = cloudData.map((row) => {
  const [name, ...place] = row as [string, ...Vec3];
  return { name, place };
});

/** The middle of the Radcliffe Wave: the model of Alves et al. 2020, Nature 578, 237. */
export const radcliffeWave = waveData as unknown as readonly Readonly<Vec3>[];

/** How long it is, pc. */
export const radcliffeWaveLength = radcliffeWave
  .slice(1)
  .reduce((long, place, i) => long + distance(radcliffeWave[i], place), 0);

/**
 * The hollow around the Sun that exploding stars have cleared: Zucker et al. 2022, Nature 601, 334, give
 * it a radius of 165 ± 6 pc. Its true shape is ragged, and it is not known where its middle is now.
 */
export const LOCAL_BUBBLE = {
  ...{ center: [0, 0, 0] as Vec3, axis: [0, 0, 1] as Vec3 },
  ...{ long: 165, wide: 165, wall: 0.14 },
};

/** Half the box around it, pc, and its cells. */
export const NEAR_REACH: Readonly<Vec3> = [2100, 2100, 330];
export const NEAR_CELLS = [256, 256, 48] as const;

/** Size of the clouds, pc. It was not measured along with their distances. */
const CLOUD = 13;
/** Clumps in a row that make up a cloud: most clouds are drawn out into threads. */
const CLUMPS = 11;
/** Half the width of the wave, which is some 20 times as long as wide, pc. */
const WAVE = 34;

/** Two bytes per cell, square roots of the gas in the clouds and in the wave. */
export function* drawNearGas(): Generator<void, Uint8Array<ArrayBuffer>, void> {
  const [wide, deep, high] = NEAR_CELLS;
  const [cx, cy, cz] = NEAR_CELLS.map((cells, i) => (2 * NEAR_REACH[i]) / cells);
  const gas = new Float32Array(wide * deep * high * 2);
  const splat = (place: Readonly<Vec3>, size: number, strength: number, channel: 0 | 1) => {
    const [i0, j0, k0] = place.map((part, i) =>
      Math.floor((part + NEAR_REACH[i]) / [cx, cy, cz][i]),
    );
    const [di, dj, dk] = [cx, cy, cz].map((cell) => Math.ceil((2.6 * size) / cell));
    for (let k = Math.max(0, k0 - dk); k <= Math.min(high - 1, k0 + dk); k++) {
      for (let j = Math.max(0, j0 - dj); j <= Math.min(deep - 1, j0 + dj); j++) {
        for (let i = Math.max(0, i0 - di); i <= Math.min(wide - 1, i0 + di); i++) {
          const x = (i + 0.5) * cx - NEAR_REACH[0];
          const y = (j + 0.5) * cy - NEAR_REACH[1];
          const z = (k + 0.5) * cz - NEAR_REACH[2];
          const off = (x - place[0]) ** 2 + (y - place[1]) ** 2 + (z - place[2]) ** 2;
          gas[((k * deep + j) * wide + i) * 2 + channel] +=
            strength * Math.exp((-0.5 * off) / (size * size));
        }
      }
    }
  };
  nearClouds.forEach(({ place }, index) => {
    let turn = TAU * chanceAt(index, 0, 7);
    // Both ways from the measured place, along a bent line close to the plane.
    for (const way of [1, -1]) {
      const at: Vec3 = [...place];
      for (let clump = 0; clump < CLUMPS / 2; clump++) {
        const [a, b, c] = [0, 1, 2].map((k) => chanceAt(index, way * clump, k) - 0.5);
        splat(at, CLOUD * (0.75 + 0.6 * a), 0.85 - 0.11 * clump, 0);
        turn += 0.9 * b;
        at[0] += way * CLOUD * 1.25 * Math.cos(turn);
        at[1] += way * CLOUD * 1.25 * Math.sin(turn);
        at[2] += CLOUD * 1.1 * c;
      }
    }
  });
  yield;
  for (let i = 1; i < radcliffeWave.length; i++) {
    const [a, b] = [radcliffeWave[i - 1], radcliffeWave[i]];
    for (let step = 0; step < 4; step++) {
      const [p, q, r] = [0, 1, 2].map((k) => chanceAt(i, step, k) - 0.5);
      const at = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * step) / 4);
      splat([at[0] + 50 * p, at[1] + 50 * q, at[2] + 35 * r], WAVE * (0.7 + 0.5 * p), 0.32, 1);
    }
  }
  yield;
  const values = new Uint8Array(gas.length);
  for (let k = 0; k < high; k++) {
    for (let j = 0; j < deep; j++) {
      for (let i = 0; i < wide; i++) {
        const at = ((k * deep + j) * wide + i) * 2;
        if (gas[at] + gas[at + 1] < 0.004) continue;
        const [x, y, z] = [i * cx, j * cy, k * cz].map((part) => part / 45);
        const ragged =
          Math.max(0, 0.25 + 2.4 * (clouds(x, y, z) - 0.36)) * (0.5 + 1.8 * threads(x + 5, y, z));
        for (const channel of [0, 1]) {
          values[at + channel] = 255 * Math.sqrt(Math.min(1, gas[at + channel] * ragged));
        }
      }
    }
    if (k % 6 === 0) yield;
  }
  return values;
}
