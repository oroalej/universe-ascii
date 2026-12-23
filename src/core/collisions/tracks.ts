import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { indexAt } from '@/core/stories/stages.ts';

/**
 * Ways through space that tools/collisions has packed: where something was, and how fast, at a number of moments. In
 * between, a cubic curve joins them. The moments lie closer together where the way bends more.
 */
export interface Track {
  /** Days, from whatever the file counts from. */
  times: Float64Array;
  /** Six numbers for each moment: place in km and speed in km/s. */
  states: Float64Array;
}

/** One track after the other: the number of its moments, the moments, and the states. */
export function parseTracks(data: ArrayBuffer): Track[] {
  const numbers = new Float64Array(data);
  const tracks: Track[] = [];
  for (let at = 0; at < numbers.length;) {
    const count = numbers[at++];
    const times = numbers.subarray(at, (at += count));
    tracks.push({ times, states: numbers.subarray(at, (at += 6 * count)) });
  }
  return tracks;
}

export const startOf = ({ times }: Track): number => times[0];
export const endOf = ({ times }: Track): number => times[times.length - 1];

/** The place at a moment, km. Before the first one and after the last one it goes straight on. */
export function placeOn({ times, states }: Track, moment: number, out: Vec3): Vec3 {
  const last = times.length - 1;
  if (moment <= times[0] || moment >= times[last]) {
    const from = 6 * (moment <= times[0] ? 0 : last);
    const past = (moment - times[from / 6]) * SECONDS_PER_DAY;
    for (let i = 0; i < 3; i++) out[i] = states[from + i] + past * states[from + 3 + i];
    return out;
  }
  const at = Math.min(last - 1, indexAt(times as unknown as number[], moment));
  const step = (times[at + 1] - times[at]) * SECONDS_PER_DAY;
  const t = (moment - times[at]) / (times[at + 1] - times[at]);
  const [t2, t3] = [t * t, t * t * t];
  const [a, b] = [6 * at, 6 * at + 6];
  for (let i = 0; i < 3; i++) {
    out[i] =
      (2 * t3 - 3 * t2 + 1) * states[a + i] +
      (t3 - 2 * t2 + t) * step * states[a + 3 + i] +
      (3 * t2 - 2 * t3) * states[b + i] +
      (t3 - t2) * step * states[b + 3 + i];
  }
  return out;
}

/** The speed at a moment, km/s: the change of the place around it. */
export function speedOn(track: Track, moment: number, out: Vec3): Vec3 {
  const step = 0.5 / SECONDS_PER_DAY;
  const before = placeOn(track, moment - step, [0, 0, 0]);
  placeOn(track, moment + step, out);
  for (let i = 0; i < 3; i++) out[i] -= before[i];
  return out;
}
