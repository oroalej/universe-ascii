import { SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { indexAt } from '@/core/stories/stages.ts';

/** Mass of the Sun times the gravitational constant, km^3/s^2: IAU 2015 Resolution B3. */
const SUN_GM = 1.3271244e11;
/** Euler's constant. */
const EULER = 0.5772156649;

/** Two points that circle each other on their last laps. */
export interface Lap {
  /** Between them, km. */
  distance: number;
  /** Laps since the start of the table, radians. */
  angle: number;
  /** Radians per second. */
  pace: number;
}

/**
 * The way of two bodies without spin that lose energy to gravitational waves, from a frequency of the
 * waves on: the post-Newtonian expansion to order 3.5, in the form called TaylorT4 (Buonanno et al. 2009,
 * Phys. Rev. D 80, 084043, equation 3.6). The distance is that of Blanchet 2014, Living Rev. Relativ. 17, 2,
 * equation 228, to second order. Bodies that bulge fall in a little sooner at the very end.
 * @param masses in Suns
 * @param from waves per second
 */
export function spiralOf(masses: readonly [number, number], from: number) {
  const total = masses[0] + masses[1];
  const n = (masses[0] * masses[1]) / total ** 2;
  const length = (SUN_GM * total) / SPEED_OF_LIGHT_KMS ** 2;
  const time = length / SPEED_OF_LIGHT_KMS;
  const pi = Math.PI;

  /** How fast v, the speed as a share of that of light, goes up, per unit of time. */
  const rise = (v: number): number =>
    ((32 * n) / 5) *
    v ** 9 *
    (1 -
      (743 / 336 + (11 * n) / 4) * v ** 2 +
      4 * pi * v ** 3 +
      (34_103 / 18_144 + (13_661 * n) / 2016 + (59 * n ** 2) / 18) * v ** 4 -
      (4159 / 672 + (189 * n) / 8) * pi * v ** 5 +
      (16_447_322_263 / 139_708_800 +
        (16 * pi ** 2) / 3 -
        (1712 / 105) * (EULER + Math.log(4 * v)) -
        (56_198_689 / 217_728 - (451 * pi ** 2) / 48) * n +
        (541 * n ** 2) / 896 -
        (5605 * n ** 3) / 2592) *
        v ** 6 +
      (-4415 / 4032 + (358_675 * n) / 6048 + (91_495 * n ** 2) / 1512) * pi * v ** 7);

  const distanceAt = (v: number): number => {
    const x = v ** 2;
    return (length / x) * (1 - (1 - n / 3) * x + ((19 * n) / 4 + n ** 2 / 9) * x ** 2);
  };

  // Even steps in the logarithm of v, up to where the bodies are 4 G M / c^2 apart.
  const start = Math.cbrt(pi * from * time);
  const steps = 3000;
  const ratio = (0.45 / start) ** (1 / steps);
  const times = [0];
  const speeds = [start];
  const angles = [0];
  for (let i = 0; i < steps; i++) {
    const low = speeds[i];
    const high = low * ratio;
    const middle = Math.sqrt(low * high);
    const across = (f: (v: number) => number) =>
      ((high - low) * (f(low) + 4 * f((low + high) / 2) + f(high))) / 6;
    if (distanceAt(middle) < 4 * length) break;
    speeds.push(high);
    times.push(times[i] + across((v) => time / rise(v)));
    angles.push(angles[i] + across((v) => v ** 3 / rise(v)));
  }
  const paces = speeds.map((v) => v ** 3 / time);
  const last = times[times.length - 1];

  /** Where they are, at a time in seconds after the start of the table. */
  function lapAt(seconds: number): Lap {
    const at = Math.min(last, Math.max(0, seconds));
    const i = Math.min(times.length - 2, indexAt(times, at));
    const step = times[i + 1] - times[i];
    const past = at - times[i];
    const gain = (paces[i + 1] - paces[i]) / step;
    const pace = paces[i] + gain * past;
    return {
      pace,
      distance: distanceAt(Math.cbrt(pace * time)),
      angle: angles[i] + paces[i] * past + (gain * past ** 2) / 2,
    };
  }

  /** When they are this far apart, seconds after the start of the table. */
  function whenApart(km: number): number {
    let [low, high] = [0, last];
    for (let i = 0; i < 60; i++) {
      const middle = (low + high) / 2;
      if (lapAt(middle).distance > km) low = middle;
      else high = middle;
    }
    return low;
  }

  return { length, seconds: last, laps: angles[angles.length - 1] / TAU, lapAt, whenApart };
}
