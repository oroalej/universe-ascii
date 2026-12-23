/**
 * The push that ’Oumuamua got besides gravity, and where it would have been without it.
 *
 * Micheli et al. 2018, Nature 559, 223 found that its path only fits with a small push away from the
 * Sun. The numbers are those of JPL’s orbit solution 16.
 */

import { AU_KM, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import { addScaled, cross, dot, length, normalize, scale, type Vec3 } from '@/core/math/vec3.ts';

/** au/day²: away from the Sun, forward in the plane of the orbit, and up from that plane. */
const PUSH = { out: 2.790193364334668e-7, ahead: 1.441264159911234e-8, up: 1.57392261588653e-8 };
/** How it gets weaker with the distance from the Sun (Marsden, Sekanina & Yeomans 1973), here for carbon monoxide or the like. */
const FADE = { alpha: 0.0408373333128795, k: 2.6, m: 2, n: 3, r0: 5 };

/** Compared with the push at the distance of the Earth. */
const shareAt = (au: number): number =>
  FADE.alpha * (au / FADE.r0) ** -FADE.m * (1 + (au / FADE.r0) ** FADE.n) ** -FADE.k;

/** From the Sun, km and km/s, on any axes. */
interface Place {
  position: Readonly<Vec3>;
  velocity: Readonly<Vec3>;
}

/** The push at a place of its path, km/s². */
export function pushAt({ position, velocity }: Place): Vec3 {
  const out = normalize([0, 0, 0], position);
  const up = cross([0, 0, 0], position, velocity);
  normalize(up, up);
  const ahead = cross([0, 0, 0], up, out);
  const strength = (shareAt(length(position) / AU_KM) * AU_KM) / SECONDS_PER_DAY ** 2;
  const push = scale([0, 0, 0], out, PUSH.out * strength);
  addScaled(push, push, ahead, PUSH.ahead * strength);
  return addScaled(push, push, up, PUSH.up * strength);
}

/** How fast the gap between the true place and the one without the push grows, km/s². */
function pull(place: Place, gap: Readonly<Vec3>): Vec3 {
  // The Sun pulls a little differently at the other place. For so small a gap, the first order will do.
  const r = length(place.position);
  const out = normalize([0, 0, 0], place.position);
  const factor = -GM_SUN / r ** 3;
  const change = scale([0, 0, 0], gap, factor);
  addScaled(change, change, out, -3 * factor * dot(out, gap));
  return addScaled(change, change, pushAt(place), -1);
}

/**
 * Where it would be if only gravity had acted since a certain day, from where it really is, km.
 * @param placeAt its true path, from the Sun
 * @param days a list of dates, the first of which is that day
 */
export function gapsWithoutPush(
  placeAt: (tdb: number) => Place,
  days: readonly number[],
  steps = 8,
): Vec3[] {
  let gap: Vec3 = [0, 0, 0];
  let speed: Vec3 = [0, 0, 0];
  const gaps: Vec3[] = [gap];
  for (let i = 1; i < days.length; i++) {
    const h = ((days[i] - days[i - 1]) / steps) * SECONDS_PER_DAY;
    for (let step = 0; step < steps; step++) {
      const tdb = days[i - 1] + ((days[i] - days[i - 1]) * step) / steps;
      const half = h / (2 * SECONDS_PER_DAY);
      const [first, middle, last] = [tdb, tdb + half, tdb + 2 * half].map(placeAt);
      // Runge-Kutta-Nyström: the pull does not depend on the speed.
      const k1 = pull(first, gap);
      const there = addScaled([0, 0, 0], addScaled([0, 0, 0], gap, speed, h / 2), k1, h ** 2 / 8);
      const k2 = pull(middle, there);
      const end = addScaled([0, 0, 0], addScaled([0, 0, 0], gap, speed, h), k2, h ** 2 / 2);
      const k3 = pull(last, end);
      const next = addScaled([0, 0, 0], gap, speed, h);
      addScaled(next, addScaled(next, next, k1, h ** 2 / 6), k2, h ** 2 / 3);
      speed = addScaled([0, 0, 0], speed, k1, h / 6);
      addScaled(speed, addScaled(speed, speed, k2, (4 * h) / 6), k3, h / 6);
      gap = next;
    }
    gaps.push(gap);
  }
  return gaps;
}
