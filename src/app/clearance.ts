import { shapeModels } from '@/app/shapeModels.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { bodies, bodyById, isSatellite } from '@/core/bodies/index.ts';
import { longestRadius, semiAxes } from '@/core/bodies/shape.ts';
import { depthBelow } from '@/core/bodies/shapeModel.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { apply, applyTranspose } from '@/core/math/mat3.ts';
import {
  add,
  addScaled,
  distance,
  length,
  normalize,
  scale,
  sub,
  type Vec3,
} from '@/core/math/vec3.ts';
import { bodyAxes } from '@/core/orientation/index.ts';

/** The camera stays this many radii away from the centre of every body it passes. */
const CLEARANCE = 1.08;
/** Next to a satellite, which itself flies only a few percent above the ground. */
const LOW_CLEARANCE = 1.004;
/** Next to a crater in the making, measured from the ground below the camera and not from the widest place. */
const LOWEST_CLEARANCE = 1.0008;

/** From the middle of a body to its ground in the direction of a place, km. */
function groundBelow(body: BodyDefinition, tdb: number, from: Readonly<Vec3>): number {
  const way = applyTranspose([0, 0, 0], bodyAxes(body, tdb), from);
  const [a, b, c] = semiAxes(body.radius);
  return length(from) / Math.hypot(way[0] / a, way[1] / b, way[2] / c);
}

/** Height above the ground of a body on which something lands, km. */
const LEAST_HEIGHT = 0.003;

/** Flights cut straight across, so this steps around anything solid that is in the way. */
export function stepAround(simulation: Simulation): void {
  const { rig, life, moonTime, tides, earth, collision, mission } = simulation;
  const { starViews, sizeViews, views } = simulation;
  if (life.active || moonTime.active || tides.active || earth.active) return;
  const { position } = rig;
  const keepAway = (center: Readonly<Vec3>, closest: number) => {
    const gap = distance(position, center);
    if (gap >= closest || gap === 0) return;
    addScaled(position, center, sub([0, 0, 0], position, center), closest / gap);
  };
  for (const { position: center, radius } of starViews.current?.bodies ?? []) {
    keepAway(center, radius * CLEARANCE);
  }
  if (sizeViews.active) {
    for (const { entry, position: center } of sizeViews.list) {
      if (entry.kind !== 'orbits') keepAway(center, entry.radius * CLEARANCE);
    }
  }
  const focus = bodyById(rig.focusId);
  const below = focus && isSatellite(focus) ? focus.parent : null;
  for (const { id, radius } of bodies) {
    const view = views.get(id);
    if (!view?.available) continue;
    // Those who land or launch need the camera close to the ground.
    if (mission.active && id === mission.stage.center) {
      stayAbove(simulation, id);
      continue;
    }
    const closest = longestRadius(radius) * (id === below ? LOW_CLEARANCE : CLEARANCE);
    if (collision.active) {
      const from = sub([0, 0, 0], position, view.position);
      if (length(from) > closest) continue;
      keepAway(view.position, groundBelow(view.body, collision.tdb, from) * LOWEST_CLEARANCE);
    } else keepAway(view.position, closest);
  }
}

/** Lifts the camera out of the ground, whatever the shape of the body. */
function stayAbove({ rig, views, snapshot }: Simulation, id: string): void {
  const view = views.get(id);
  if (!view) return;
  const { position, focusPosition } = rig;
  const { shape } = view.body.appearance;
  const axes = bodyAxes(view.body, snapshot.tdb);
  if (shape) {
    const model = shapeModels.get(shape.file);
    if (!model || distance(position, view.position) > longestRadius(view.body.radius)) return;
    // Up is what it is for the craft in view, or for the camera itself.
    const up = sub([0, 0, 0], rig.focusId === id ? position : focusPosition, view.position);
    normalize(up, up);
    const inside = sub([0, 0, 0], position, view.position);
    const depth = depthBelow(
      model,
      applyTranspose(inside, axes, inside),
      applyTranspose([0, 0, 0], axes, up),
    );
    if (depth > 0) addScaled(position, position, up, depth + LEAST_HEIGHT);
    return;
  }
  const place = applyTranspose([0, 0, 0], axes, sub([0, 0, 0], position, view.position));
  const radii = semiAxes(view.body.radius);
  const height = Math.hypot(...place.map((value, i) => value / (radii[i] + LEAST_HEIGHT)));
  if (height >= 1 || height === 0) return;
  add(position, apply(place, axes, scale(place, place, 1 / height)), view.position);
}
