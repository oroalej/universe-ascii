export type Knot = readonly [at: number, value: number];

/** Straight lines between points in order of `at`. Beyond both ends the last value stays. */
export function interpolate(knots: readonly Knot[], at: number): number {
  const next = knots.findIndex(([x]) => x > at);
  if (next === 0) return knots[0][1];
  if (next < 0) return knots[knots.length - 1][1];
  const [x0, y0] = knots[next - 1];
  const [x1, y1] = knots[next];
  return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
}

/** 0 before `start`, 1 after `end`, and an even curve in between. */
export function ramp(start: number, end: number, at: number): number {
  const t = Math.min(1, Math.max(0, (at - start) / (end - start)));
  return t * t * (3 - 2 * t);
}
