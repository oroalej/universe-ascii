import type { BufferGeometry } from 'three';
import { ramp } from '@/core/stories/stages.ts';
import type { LoosePart } from '@/scene/missionModels.ts';
import { build, type Triple } from '@/scene/parts/craft.ts';

/** Seconds for the lines to run out, and for the cloth to fill after that and once nothing holds it back. */
const RUNS_OUT = 1.2;
const FILLS = 2.5;
/** How wide it is while a line around its rim keeps it from opening. */
const HELD = 0.4;

/** How wide open it is, from 0 to 1. It opens in two steps, or the jerk would be too hard. */
function width(age: number, heldFor: number): number {
  const first = HELD * (0.2 + 0.8 * ramp(age, 0.4 * RUNS_OUT, RUNS_OUT + 0.5 * FILLS));
  return first + (1 - HELD) * ramp(age, heldFor, heldFor + FILLS) ** 2;
}

/**
 * Moves one of several parachutes: it comes out, opens, and then sways and breathes on lines of its own.
 * @param heldFor seconds until it may open all the way, which is an estimate
 */
export const swaying =
  (which: number, heldFor: number, far = 0.035): LoosePart['move'] =>
  (mesh, age, clock) => {
    const sway = (pace: number, phase: number) => Math.sin(clock * pace + phase + 2.1 * which);
    mesh.rotation.set(0, far * sway(0.9, 0), far * sway(0.7, 1.3));
    const wide = width(age, heldFor) * (1 + 0.025 * sway(1.7, 0.4));
    mesh.scale.set(0.3 + 0.7 * ramp(age, 0, RUNS_OUT), wide, wide);
    return true;
  };

/** A parachute above a capsule, m: its cloth, its lines, and where the middle of its cloth is: up, east and north. */
export interface Canopy {
  cloth: BufferGeometry[];
  lines: BufferGeometry[];
  at: Triple;
}

/** Parachutes that sway above a capsule. The last two numbers are those of `swaying`. */
export const overhead = (canopies: readonly Canopy[], heldFor: number, far?: number): LoosePart[] =>
  canopies.map(({ cloth, lines }, i) => ({
    geometry: build([...cloth, ...lines]).hull,
    move: swaying(i, heldFor, far),
  }));

/** Speeds of a parachute that no longer carries anything, m/s: as it is let go, and a few seconds later. */
const SINKS = { first: 9, then: 4.6, slows: 0.7 };

/** How far it has come down so many seconds after it was let go, m. */
const sunk = (t: number): number =>
  SINKS.then * t + ((SINKS.first - SINKS.then) / SINKS.slows) * (1 - Math.exp(-SINKS.slows * t));

/** Seconds until something that high above the water lies on it. */
function fallTime(height: number): number {
  let t = 0;
  while (sunk(t) < height) t += 0.05;
  return t;
}

/**
 * Parachutes that a capsule lets go when it touches the water: they lose their air, lean over in the wind, and come down
 * next to it, some of their lines first. How they fall is an estimate.
 * @param to where each of them lies in the end, m to the east and to the north
 */
export const settling = (
  canopies: readonly Canopy[],
  to: readonly (readonly [east: number, north: number])[],
): LoosePart[] =>
  canopies.flatMap(({ cloth, lines, at: [up, east, north] }, i) => {
    const lasts = fallTime(up);
    const [aside, ahead] = [to[i][0] - east, to[i][1] - north];
    const way = Math.atan2(ahead, aside);
    const where = (t: number) => {
      const s = ramp(t, 0, lasts);
      return { s, high: Math.max(0, up - sunk(t)), gone: s * s * (1.6 - 0.6 * s) };
    };
    // It turns around the middle of its cloth.
    const own = build(cloth).hull.translate(-up, -east, -north);
    return [
      {
        geometry: own,
        move: (mesh, t, clock) => {
          if (t < 0 || t > lasts + 1.2) return false;
          const { s, high, gone } = where(t);
          const flat = ramp(t, lasts - 0.6, lasts + 1);
          const flutter = 0.07 * Math.sin(5.1 * clock + 2 * i) * s;
          mesh.position.set(high + 0.4, east + aside * gone, north + ahead * gone);
          const lean = 1.15 * s * (1 - 0.8 * flat) + flutter;
          mesh.rotation.set(0.5 * flutter, -Math.sin(way) * lean, Math.cos(way) * lean);
          mesh.scale.set((1 - 0.45 * s) * (1 - 0.94 * flat), 1 - 0.5 * s + flutter, 1 - 0.38 * s);
          return true;
        },
      },
      {
        geometry: build(lines).hull,
        move: (mesh, t) => {
          const { high, gone } = where(t);
          if (t < 0 || high < 2) return false;
          mesh.position.set(-3.2 * ramp(t, 0, 0.8), aside * gone, ahead * gone);
          mesh.scale.set(high / up, 1 - 0.4 * gone, 1 - 0.4 * gone);
          return true;
        },
      },
    ] satisfies LoosePart[];
  });
