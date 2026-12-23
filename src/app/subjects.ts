import { APOPHIS_ORBITS, APOPHIS_SUBJECTS } from '@/app/apophis.ts';
import * as birthday from '@/app/birthday.ts';
import * as collisions from '@/app/collisions/index.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/index.ts';

/** What stories in the solar system leave out, so that whatever they are about stands out. */

/** How bright an orbit is drawn, 0 to 1. */
export function orbitStrength(simulation: Simulation, { id, kind }: BodyDefinition): number {
  const { apophis, collision } = simulation;
  if (collision.active) return collisions.orbitStrength(simulation, kind);
  if (!apophis.active) return birthday.orbitStrength(simulation, kind);
  return APOPHIS_ORBITS[apophis.place.stage.id].includes(id) ? 1 : 0;
}

/** Which bodies have a name. */
export function namedBodies(simulation: Simulation): (body: BodyDefinition) => boolean {
  const { apophis, collision } = simulation;
  if (collision.active) return ({ id }) => collisions.isNamed(collision.story, id);
  if (!apophis.active) return birthday.namedBodies(simulation);
  const { stage } = apophis.place;
  // Next to OSIRIS-APEX, everything in the background is Apophis.
  if (stage.id === 'after' && apophis.shot < 1) return () => false;
  const named = APOPHIS_SUBJECTS[stage.id];
  return ({ id }) => named.includes(id);
}

/** Whether craft are shown. */
export const showsCraft = (simulation: Simulation): boolean =>
  !simulation.apophis.active && birthday.showsCraft(simulation);
