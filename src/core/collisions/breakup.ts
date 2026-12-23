import { between, smoothWeights } from '@/core/tides/record.ts';

/** Reads the file of tools/collisions/pack_breakup.py: a comet of loose rubble that Jupiter tears apart. */
export interface BreakUp {
  count: number;
  moments: readonly BreakUpMoment[];
  /** Of each grain, km. */
  radii: Float32Array;
}
interface BreakUpMoment {
  /** Hours from the closest approach. */
  time: number;
  /** Length of one step of `places`, km. */
  step: number;
  /** Three numbers for each grain, from the middle of all: away from Jupiter at the closest point, ahead, and north. */
  places: Int16Array;
  /** How much sunlight reaches each grain, 0 to 255. */
  light: Uint8Array;
}

export function parseBreakUp(data: ArrayBuffer): BreakUp {
  const [many, count] = new Uint32Array(data, 0, 2);
  const heads = new Float32Array(data, 8, 2 * many);
  let at = 8 + heads.byteLength;
  const radii = new Float32Array(data, at, count);
  at += radii.byteLength;
  const steps = new Int16Array(data, at, 3 * count * many);
  at += steps.byteLength;
  const light = new Uint8Array(data, at, count * many);
  const moments = Array.from({ length: many }, (_, i) => ({
    ...{ time: heads[2 * i], step: heads[2 * i + 1] },
    places: steps.subarray(3 * count * i, 3 * count * (i + 1)),
    light: light.subarray(count * i, count * (i + 1)),
  }));
  return { count, moments, radii };
}

/** Fills in where each grain is, km, and in the fourth number how much sunlight reaches it, 0 to 1. */
export function grainsAt({ count, moments }: BreakUp, hours: number, out: Float32Array): void {
  const last = moments.length - 1;
  const time = Math.min(moments[last].time, Math.max(moments[0].time, hours));
  const { index, share } = between(moments, time);
  const four = [index - 1, index, index + 1, index + 2].map((i) => Math.min(last, Math.max(0, i)));
  const times = four.map((i) => moments[i].time) as [number, number, number, number];
  if (index === 0) times[0] = 2 * times[1] - times[2];
  if (index === last - 1) times[3] = 2 * times[2] - times[1];
  const weights = smoothWeights(times, share);
  const [a, b, c, d] = four.map((i) => moments[i].places);
  const [p, q, r, s] = four.map((i, k) => moments[i].step * weights[k]);
  const [from, to] = [moments[index].light, moments[index + 1].light];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) {
      const at = 3 * i + k;
      out[4 * i + k] = a[at] * p + b[at] * q + c[at] * r + d[at] * s;
    }
    out[4 * i + 3] = (from[i] + (to[i] - from[i]) * share) / 255;
  }
}
