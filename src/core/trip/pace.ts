import { indexAt } from '@/core/stories/stages.ts';

/**
 * How fast the film of the trip runs along its road. Next to each planet it is slow enough to look around, and
 * far from everything it leaps across the empty space, all without a jolt.
 */

export interface Stop {
  /** Along the road, km. */
  at: number;
  /** How close the road comes, km: the scale on which something is to be seen there. */
  near: number;
  /** Seconds of the film for that much of the road, right at the stop. */
  seconds: number;
}

/**
 * Further away the film speeds up with this power of the distance. Above 1, even an endless way takes a
 * finite time.
 */
const HASTE = 1.6;
/** The start: how far the trip is when its first leap by a factor of e is over, km, and how long that takes. */
const START = { km: 0.008, seconds: 0.4 };
/** Nodes per factor of e of the distance to a stop. */
const FINENESS = 12;
/** Points and weights of Gauss and Legendre between 0 and 1. */
const GAUSS = [
  [0.5 - Math.sqrt(15) / 10, 5 / 18],
  [0.5, 8 / 18],
  [0.5 + Math.sqrt(15) / 10, 5 / 18],
] as const;

export interface Pace {
  /** Seconds of the film to the end of the road. */
  seconds: number;
  /** How far the trip has got after some seconds, km. */
  kmAt: (seconds: number) => number;
  /** The other way round. */
  secondsAt: (km: number) => number;
  /** km of the road per second of the film. */
  speedAt: (km: number) => number;
}

/**
 * @param stops in their order along the road, the first of them at its start
 * @param leap seconds that the first way from one stop to the next takes at least, and each of the others
 */
export function paceAlong(
  stops: readonly Stop[],
  end: number,
  leap: { first: number; then: number },
): Pace {
  const first = stops[1].at;
  const kms = [...stops.map(({ at }) => at), end];
  /** Seconds of the film per km. */
  const slowness = (km: number): number => {
    const leg = Math.min(stops.length - 1, indexAt(kms, km));
    let sum = (START.seconds / (START.km + km)) * (1 + km / first) ** -1.5;
    // It changes from leg to leg, but next to a stop it is nothing compared with the others.
    sum += (leg === 0 ? leap.first : leap.then) / (kms[leg + 1] - kms[leg]);
    for (const { at, near, seconds } of stops) {
      sum += (seconds / near) * (1 + ((km - at) / near) ** 2) ** (-HASTE / 2);
    }
    return sum;
  };

  const nodes = [0, end];
  const add = (km: number) => {
    if (km > 0 && km < end) nodes.push(km);
  };
  const step = 1 / FINENESS;
  for (let i = 1; START.km * Math.expm1(i * step) < first; i++)
    add(START.km * Math.expm1(i * step));
  for (const { at, near } of stops) {
    add(at);
    for (let i = 1; near * Math.sinh(i * step) < end; i++) {
      add(at - near * Math.sinh(i * step));
      add(at + near * Math.sinh(i * step));
    }
  }
  nodes.sort((a, b) => a - b);
  const places = nodes.filter((km, i) => i === 0 || km > nodes[i - 1]);
  const times = [0];
  for (let i = 1; i < places.length; i++) {
    const [from, width] = [places[i - 1], places[i] - places[i - 1]];
    const part = GAUSS.reduce((sum, [at, share]) => sum + share * slowness(from + at * width), 0);
    times.push(times[i - 1] + part * width);
  }
  const speeds = places.map((km) => 1 / slowness(km));
  const seconds = times[times.length - 1];

  const kmAt = (time: number): number => {
    if (time <= 0) return 0;
    if (time >= seconds) return end;
    const i = indexAt(times, time);
    const width = times[i + 1] - times[i];
    const t = (time - times[i]) / width;
    const [t2, t3] = [t * t, t * t * t];
    // From the closer end, or the first metres would drown in the rounding of large numbers.
    const way = places[i + 1] - places[i];
    return (
      places[i] +
      way * (3 * t2 - 2 * t3) +
      width * (speeds[i] * (t3 - 2 * t2 + t) + speeds[i + 1] * (t3 - t2))
    );
  };
  return {
    ...{ seconds, kmAt },
    speedAt: (km) => 1 / slowness(km),
    secondsAt(km) {
      const i = Math.min(places.length - 2, indexAt(places, km));
      let [low, high] = [times[i], times[i + 1]];
      for (let step = 0; step < 50; step++) {
        const middle = (low + high) / 2;
        if (kmAt(middle) < km) low = middle;
        else high = middle;
      }
      return (low + high) / 2;
    },
  };
}
