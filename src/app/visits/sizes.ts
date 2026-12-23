import type { CameraPose } from '@/app/CameraRig.ts';
import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { LINE_SUN, neighbour } from '@/app/sizes.ts';
import { visit } from '@/app/visits/visit.ts';
import { sizeEntry, type SizeEntry } from '@/core/sizes/index.ts';

/** Flies to something in the line-up of sizes, which ends the tour along it. */
export function visitSize(
  simulation: Simulation,
  entry: SizeEntry,
  pose?: Partial<CameraPose>,
  instant?: boolean,
): void {
  simulation.sizeTour.stop();
  visit(simulation, {
    place: { size: entry.id },
    fly: (navigator) => navigator.flyToSize(entry, pose, instant),
  });
}

/** Flies on to a stop of the tour. */
function tourTo(simulation: Simulation, entry: SizeEntry): void {
  visit(simulation, {
    clock: { playing: true },
    place: { size: entry.id },
    fly: (navigator) => navigator.flyToSize(entry),
  });
  simulation.rig.guided = true;
}

/** Starts at the Sun, or at another entry, and goes on to ever larger ones. */
export function playSizes(simulation: Simulation, from = LINE_SUN): void {
  tourTo(simulation, sizeEntry(from)!);
  simulation.sizeTour.start();
  simulation.notify();
}

/** Pauses the tour, or goes on from here. After the last one it starts over. */
export function toggleTour(simulation: Simulation): void {
  const { sizeTour, rig } = simulation;
  if (!sizeTour.playing) return playSizes(simulation, neighbour(rig.focusId, 1) && rig.focusId);
  sizeTour.stop();
  simulation.notify();
}

/** Opens the line-up at the Sun. The tour waits for a click where people prefer less motion. */
export function showSizes(simulation: Simulation): void {
  if (prefersReducedMotion()) visitSize(simulation, sizeEntry(LINE_SUN)!);
  else playSizes(simulation);
}

/** Call once per frame. */
export function advanceTour(simulation: Simulation, seconds: number): void {
  const next = simulation.sizeTour.advance(simulation, seconds);
  if (next) tourTo(simulation, next);
}
