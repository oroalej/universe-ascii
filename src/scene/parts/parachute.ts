import type { LoosePart } from '@/scene/missionModels.ts';
import { ramp } from '@/core/stories/stages.ts';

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
