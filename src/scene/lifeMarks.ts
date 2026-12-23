import type { Simulation } from '@/app/Simulation.ts';
import { bodies } from '@/core/bodies/index.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { discEdges } from '@/core/stars/birth.ts';
import { MOST_LAYERS } from '@/core/stars/inside.ts';
import { distance } from '@/core/math/vec3.ts';
import { useSettings } from '@/state/settings.ts';

const COMPANION = 'life-companion';
const layerMark = (index: number): string => `life-layer-${index}`;
const ZONE = 'life-zone';
/** Edges in the disc that planets come from. */
const EDGES = {
  dust: { id: 'life-dust', label: 'Too hot for dust inside' },
  ice: { id: 'life-ice', label: 'Water is ice from here on' },
};
const orbitMark = (planet: string): string => `life-${planet}`;

/** Names in the story of a star's life. */
export const lifeMarks: readonly { id: string; label: string }[] = [
  { id: COMPANION, label: 'Sun today' },
  ...bodies
    .filter(({ kind }) => kind === 'planet')
    .map(({ id, name }) => ({ id: orbitMark(id), label: name })),
  { id: ZONE, label: 'Water could be liquid here' },
  ...Object.values(EDGES),
  ...Array.from({ length: MOST_LAYERS }, (_, i) => ({ id: layerMark(i), label: '' })),
];

const FOR_SIZE = {
  sun: 'Sun, for size',
  jupiter: 'Jupiter, for size',
  earth: 'Earth, for size',
  phobos: 'Phobos, for size',
};

/** From the camera's side of an orbit towards the right, radians. */
const ASIDE = 1.15;
/** An orbit gets a name between these sizes, in distances of the camera. */
const NAMED = { least: 0.07, most: 1.1 };

interface LifeMark {
  at: Vec3;
  text: string;
  /** Whether the name ends there, instead of starting there. */
  ends?: boolean;
}

/** Where each name goes, relative to the camera, and what it says. */
export function locateLifeMarks(simulation: Simulation, shown: boolean): Map<string, LifeMark> {
  const found = new Map<string, LifeMark>();
  const { lifeView, rig } = simulation;
  if (!shown || !lifeView) return found;
  const { companion, orbits, local, drawRadius, borrowed, inside, mild, nursery, state } = lifeView;
  if (inside) {
    inside.layers.forEach(({ name }, i) => {
      found.set(layerMark(i), { at: inside.marks[i].to, text: name, ends: true });
    });
    return found;
  }
  if (companion && companion.strength > 0.5) {
    const text = !borrowed && companion.id === 'sun' ? 'Sun today' : FOR_SIZE[companion.id];
    // Below the ball, where it hides nothing, and from its left edge on.
    const at = companion.local.map(
      (v, i) => v - companion.radius * (1.35 * rig.up[i] + companion.right[i]),
    ) as Vec3;
    found.set(COMPANION, { at, text });
  }
  if (!useSettings.getState().toggles.orbits) return found;
  /** On the left side of a circle around the star. */
  const beside = (radius: number): Vec3 => {
    const angle = rig.yaw - ASIDE;
    return [local[0] + radius * Math.cos(angle), local[1] + radius * Math.sin(angle), local[2]];
  };
  // The dust around a white dwarf comes from crumbs, and has neither.
  if (
    nursery &&
    !nursery.disc.inner &&
    nursery.disc.strength > 0.4 &&
    nursery.cloud.strength < 0.3
  ) {
    const edges = discEdges(state.light);
    for (const edge of ['dust', 'ice'] as const) {
      const size = edges[edge] / rig.distance;
      if (size < NAMED.least || size > NAMED.most) continue;
      found.set(EDGES[edge].id, { at: beside(edges[edge]), text: EDGES[edge].label, ends: true });
    }
  }
  if (mild && mild.strength > 0.3 && mild.to < NAMED.most * rig.distance) {
    found.set(ZONE, { at: beside((mild.from + mild.to) / 2), text: 'Water could be liquid here' });
  }
  for (const { id, name, center, major, minor, strength, doomed } of orbits) {
    const size = Math.hypot(...major) / rig.distance;
    if (strength < 0.1 || size < NAMED.least || size > NAMED.most) continue;
    const angle = rig.yaw + ASIDE - Math.atan2(major[1], major[0]);
    const at = center.map(
      (v, i) => v + major[i] * Math.cos(angle) + minor[i] * Math.sin(angle),
    ) as Vec3;
    if (!doomed && distance(at, local) < drawRadius) continue;
    found.set(orbitMark(id), {
      at,
      text: doomed
        ? `${name} is gone`
        : borrowed
          ? `${name}’s orbit`
          : nursery
            ? `${name}’s orbit today`
            : name,
    });
  }
  return found;
}
