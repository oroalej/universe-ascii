import { deepSpace } from '@/core/bodies/catalog/deep-space.ts';
import { dwarfPlanets } from '@/core/bodies/catalog/dwarf-planets.ts';
import { innerMoons } from '@/core/bodies/catalog/moons-inner.ts';
import { jupiterMoons } from '@/core/bodies/catalog/moons-jupiter.ts';
import { outerMoons } from '@/core/bodies/catalog/moons-outer.ts';
import { saturnMoons } from '@/core/bodies/catalog/moons-saturn.ts';
import { uranusMoons } from '@/core/bodies/catalog/moons-uranus.ts';
import { planets } from '@/core/bodies/catalog/planets.ts';
import { asteroids, comets } from '@/core/bodies/catalog/small-bodies.ts';
import { satellites } from '@/core/bodies/catalog/satellites.ts';
import { visitors } from '@/core/bodies/catalog/visitors.ts';
import { sun } from '@/core/bodies/catalog/sun.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';

export type * from '@/core/bodies/types.ts';

/** Every body, with parents always listed before their children. */
export const bodies: readonly BodyDefinition[] = [
  sun,
  ...planets,
  ...dwarfPlanets,
  ...innerMoons,
  ...jupiterMoons,
  ...saturnMoons,
  ...uranusMoons,
  ...outerMoons,
  ...asteroids,
  ...comets,
  ...visitors,
  ...satellites,
  ...deepSpace,
];

const byId = new Map(bodies.map((body) => [body.id, body]));
const byParent = new Map<string, BodyDefinition[]>();
for (const body of bodies) {
  if (body.parent === null) continue;
  const siblings = byParent.get(body.parent);
  if (siblings) siblings.push(body);
  else byParent.set(body.parent, [body]);
}

/** Returns undefined for unknown ids, which can arrive through URLs. */
export const bodyById = (id: string): BodyDefinition | undefined => byId.get(id);

/** Direct children, in catalogue order. */
export const childrenOf = (id: string): readonly BodyDefinition[] => byParent.get(id) ?? [];

export const moonsOf = (id: string): readonly BodyDefinition[] =>
  childrenOf(id).filter((child) => child.kind === 'moon');

/** GM of the body alone, km^3/s^2; 0 when unmeasured, which is negligible in every such case. */
export const gmOf = (id: string): number => byId.get(id)?.gm ?? 0;

/**
 * GM of a body plus its catalogued moons, km^3/s^2: the value that governs the
 * heliocentric motion of the system barycentre. Not meaningful for the Sun.
 */
export const systemGm = (id: string): number =>
  childrenOf(id).reduce((sum, moon) => sum + (moon.gm ?? 0), gmOf(id));

/** A satellite in the everyday sense. Craft further out have no ground below to ride along above. */
export const isSatellite = (body: BodyDefinition | undefined): boolean =>
  body?.spacecraft?.realm === 'earth';
