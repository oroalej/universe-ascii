/**
 * How a steady wind flows around an obstacle that blows a wind of its own: the potential flow of a
 * point source in a uniform stream. Parker (1961) used it as the first model of the heliosphere.
 *
 * All of it is symmetric about the axis the wind blows along. Points are given as `x`, the distance
 * from the source towards where the wind comes from, and `rho`, the distance from the axis.
 */

import type { Mat3 } from '@/core/math/mat3.ts';
import { cross, normalize, type Vec3 } from '@/core/math/vec3.ts';

/**
 * Axes of a wind as columns: x towards where it comes from, then to the left and up when looking
 * that way with `[0, 0, 1]` at the top.
 */
export function windAxes(windward: Readonly<Vec3>): Mat3 {
  const y = normalize([0, 0, 0], cross([0, 0, 0], [0, 0, 1], windward));
  const z = cross([0, 0, 0], windward, y);
  return [windward[0], y[0], z[0], windward[1], y[1], z[1], windward[2], y[2], z[2]];
}

export type FlowPoint = readonly [x: number, rho: number];
export type FlowField = (x: number, rho: number) => FlowPoint;

/**
 * Distance from the source to the surface where the two winds meet.
 * @param nose distance at the front
 * @param angle from the direction the wind comes from, radians
 */
export const meetingSurface = (nose: number, angle: number): number => nose / Math.cos(angle / 2);

/** Velocity field with the given speed far away and the given distance to the front. */
export function flowAround(nose: number, speed: number): FlowField {
  return (x, rho) => {
    const pull = (speed * nose * nose) / Math.hypot(x, rho) ** 3;
    return [pull * x - speed, pull * rho];
  };
}

/** Places reached at equal steps in time: x and rho in turn. */
export interface Streamline {
  readonly points: Float32Array;
  readonly length: number;
}

/**
 * Follows the wind from a starting point until it has gone past `end` on the far side.
 * @param step time between points
 */
export function traceWind(
  field: FlowField,
  start: FlowPoint,
  step: number,
  end: number,
  maxLength = 2000,
): Streamline {
  const values: number[] = [];
  let [x, rho] = start;
  while (x > end && values.length < maxLength * 2) {
    values.push(x, rho);
    // Classical Runge-Kutta.
    const [ax, ar] = field(x, rho);
    const [bx, br] = field(x + (ax * step) / 2, rho + (ar * step) / 2);
    const [cx, cr] = field(x + (bx * step) / 2, rho + (br * step) / 2);
    const [dx, dr] = field(x + cx * step, rho + cr * step);
    x += ((ax + 2 * bx + 2 * cx + dx) * step) / 6;
    rho += ((ar + 2 * br + 2 * cr + dr) * step) / 6;
  }
  return { points: Float32Array.from(values), length: values.length / 2 };
}
