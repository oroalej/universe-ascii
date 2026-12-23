import { FILM_END, pairAt, waveAt } from '@/core/kilonova/story.ts';

/** The sound begins this many seconds before the crash: before that, the waves are too deep to hear. */
export const CHIRP_FROM = -14;
const FADES = 0.6;

/** The waves of the last seconds as air pressure, from -1 to 1, at the pitch that they had. */
export function chirpOf(sampleRate: number): Float32Array {
  const samples = new Float32Array(Math.ceil((FILM_END - CHIRP_FROM) * sampleRate));
  for (let i = 0; i < samples.length; i++) {
    const time = CHIRP_FROM + i / sampleRate;
    const { angle } = pairAt(time);
    const fades = Math.min(1, i / (FADES * sampleRate), (FILM_END - time) / 0.003);
    samples[i] = Math.max(0, fades) * waveAt(time) * Math.cos(2 * angle);
  }
  return samples;
}
