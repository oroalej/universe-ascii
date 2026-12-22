import { MERGER_AXES, mergerView } from '@/app/merger.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { FIRST_WAVE, holesAt, LENGTH_KM, MERGER, pairAt } from '@/core/gravity/firstWave.ts';
import { apply } from '@/core/math/mat3.ts';
import { length, sub, type Vec3 } from '@/core/math/vec3.ts';

const [heavier, lighter] = FIRST_WAVE.masses;

/** Names of the two black holes, and of the one that they become. */
export const mergerMarks = [
  { id: 'merger-heavier', label: `${heavier} Suns` },
  { id: 'merger-lighter', label: `${lighter} Suns` },
  { id: 'merger-touching', label: 'Becoming one' },
  { id: 'merger-final', label: `One hole, ${FIRST_WAVE.finalMass} Suns` },
] as const;

/** Radius of a shadow in G M / c^2. */
const SHADOW = Math.sqrt(27);
/** Distance below which the two dark discs run into each other. */
const TOUCHING = 6;
/** Further out than this the holes are too small to name, km. */
const NAMED_WITHIN = 240 * LENGTH_KM;

export interface MergerMark {
  id: string;
  /** Relative to the camera, km. */
  at: Vec3;
  /** Of the dark disc, km. */
  radius: number;
}

export function locateMergerMarks(simulation: Simulation, shown: boolean): MergerMark[] {
  const view = shown ? mergerView(simulation) : null;
  if (!view || view.strength < 0.6 || length(view.offset) > NAMED_WITHIN) return [];
  const { time } = simulation.mergerTime;
  const holes = holesAt(time);
  const mark = (id: string, place: Readonly<Vec3>, mass: number): MergerMark => {
    const turned = apply([0, 0, 0], MERGER_AXES, place).map((v) => v * LENGTH_KM) as Vec3;
    return { id, at: sub(turned, turned, view.offset), radius: SHADOW * mass * LENGTH_KM };
  };
  if (time > MERGER) return [mark(mergerMarks[3].id, [0, 0, 0], holes[0].mass + holes[1].mass)];
  // This close, each bends the other out of its place.
  if (pairAt(time).distance < TOUCHING) return [mark(mergerMarks[2].id, [0, 0, 0], 1.25)];
  return holes.map(({ place, mass }, i) => mark(mergerMarks[i].id, place, mass));
}
