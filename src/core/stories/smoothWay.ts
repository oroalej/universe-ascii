import { indexAt } from '@/core/stories/stages.ts';

/**
 * A smooth way through values at rising places, that never overshoots: Fritsch & Butland 1984, SIAM J. Sci.
 * Stat. Comput. 5, 300. It is flat at both ends.
 */
export function smoothWay(
  places: readonly number[],
  values: readonly number[],
): (place: number) => number {
  const last = places.length - 1;
  const steps = places.slice(1).map((place, i) => place - places[i]);
  const rises = steps.map((step, i) => (values[i + 1] - values[i]) / step);
  const slopes = places.map((_, i) => {
    if (i === 0 || i === last || rises[i - 1] * rises[i] <= 0) return 0;
    const [before, after] = [steps[i - 1], steps[i]];
    const [first, second] = [2 * after + before, after + 2 * before];
    return (first + second) / (first / rises[i - 1] + second / rises[i]);
  });
  return (place) => {
    if (place <= places[0]) return values[0];
    if (place >= places[last]) return values[last];
    const i = indexAt(places, place);
    const t = (place - places[i]) / steps[i];
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * values[i] +
      (t3 - 2 * t2 + t) * steps[i] * slopes[i] +
      (3 * t2 - 2 * t3) * values[i + 1] +
      (t3 - t2) * steps[i] * slopes[i + 1]
    );
  };
}

/** The same through points, each written as its place and its value. */
export const wayThrough = (points: readonly (readonly [place: number, value: number])[]) =>
  smoothWay(
    points.map(([place]) => place),
    points.map(([, value]) => value),
  );
