import { axesIn, type Direction, facing, placeIn, type Shot } from '@/app/collisions/camera.ts';
import type { CollisionTime } from '@/app/CollisionTime.ts';
import { cometCamera } from '@/app/collisions/comet.ts';
import { dartCamera } from '@/app/collisions/dart.ts';
import type { Simulation } from '@/app/Simulation.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import type { CollisionId, CollisionStory } from '@/core/collisions/story.ts';
import { createState } from '@/core/ephemeris/types.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply, identity, type Mat3, multiply, transpose, turnBetween } from '@/core/math/mat3.ts';
import { copy, sub, type Vec3 } from '@/core/math/vec3.ts';
import { ramp } from '@/core/stories/stages.ts';

/** The place that the camera circles in these stories. It moves with them. */
export const COLLISION_PLACE = 'collision';

/** What a camera of a story needs to know about a moment. */
export interface CollisionMoment {
  tdb: number;
  /** Days from the event that the story counts from. */
  moment: number;
  /** Seconds into the story. */
  seconds: number;
  /** Where the centre of a body is, km from the barycentre of the solar system on ecliptic axes. */
  body: (id: string) => Vec3;
}

/** The camera of one story. */
export interface CollisionCamera {
  shotAt: (seconds: number) => Shot;
  direction: Direction<string, string>;
  /** Null while something that it needs is still loading. */
  locate: (place: string, now: CollisionMoment) => Vec3 | null;
  axes: (name: string, now: CollisionMoment) => Mat3 | null;
  /** How close the camera may come at a second of the story, km. */
  closest: (seconds: number) => number;
  farthest: number;
  /** The body whose ground the camera turns with while days fly by. */
  ridesOn?: (seconds: number) => string | null;
  /** Starts loading what it needs, and says whether that is there. */
  ready: (seconds: number) => boolean;
}

const CAMERAS: Readonly<Record<CollisionId, CollisionCamera>> = {
  comet: cometCamera,
  dart: dartCamera,
};
export const cameraOf = ({ id }: CollisionStory): CollisionCamera => CAMERAS[id];

const state = createState();
/** The centre of a body on a date. Bodies that were already moved there this frame are only looked up. */
function bodyPlace({ system, snapshot, views }: Simulation, id: string, tdb: number): Vec3 {
  const view = views.get(id);
  if (view?.available && snapshot.tdb === tdb) return [...view.position];
  if (!system.stateAt(id, tdb, state)) return view ? [...view.position] : [0, 0, 0];
  return apply([0, 0, 0], ICRF_TO_ECLIPTIC, state.position);
}

export function momentOf(simulation: Simulation): CollisionMoment {
  const { moment, seconds, tdb } = simulation.collision;
  return { moment, seconds, tdb, body: (id) => bodyPlace(simulation, id, tdb) };
}

/** What the camera circles, km from the barycentre of the solar system. False while that is not known yet. */
export function locateCollision(simulation: Simulation, out: Vec3): boolean {
  const { story, seconds, arrival } = simulation.collision;
  // Until the camera leaves for this story it stays where the one before has ended.
  if (arrival) return false;
  const { direction, locate } = cameraOf(story);
  const now = momentOf(simulation);
  let known = true;
  const place = placeIn(direction.places, seconds, (id) => {
    const at = locate(id, now);
    known &&= at !== null;
    return at ?? [0, 0, 0];
  });
  if (known) copy(out, place);
  return known;
}

/** How the story turns the camera, before the user does. */
export function collisionAxes(simulation: Simulation): Mat3 | null {
  const { story, seconds } = simulation.collision;
  const { direction, axes, shotAt } = cameraOf(story);
  const now = momentOf(simulation);
  let known = true;
  const turned = axesIn(direction.axes, seconds, (id) => {
    const own = axes(id, now);
    known &&= own !== null;
    return own ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
  });
  return known ? facing(turned, shotAt(seconds)) : null;
}

/** The body whose ground the camera turns with, if there is one. */
export const riddenOn = ({ collision }: Simulation): string | null =>
  (collision.active &&
    !collision.arrival &&
    cameraOf(collision.story).ridesOn?.(collision.seconds)) ||
  null;

/** Whether the story cannot start yet. */
export const isWaiting = ({ collision, store }: Simulation): boolean =>
  !cameraOf(collision.story).ready(collision.seconds) || !store.hasPlanets(collision.tdb);

/** How close the camera may come, km, and how far away it can go. */
export function collisionZoom({ collision }: Simulation): { min: number; max: number } {
  const { story, seconds, shot } = collision;
  const { closest, farthest, shotAt } = cameraOf(story);
  const { distance } = shotAt(seconds);
  // Never further than where the story puts the camera, or it would not find back to its own distance.
  return { min: Math.min(closest(seconds), 0.8 * distance, 0.8 * shot), max: farthest };
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.35;

/** Sends the camera off to where the story has got. */
function arrive(
  simulation: Simulation,
  { pose, instant }: NonNullable<CollisionTime['arrival']>,
): void {
  const { collision, navigator } = simulation;
  collision.arrival = null;
  collision.shot = cameraOf(collision.story).shotAt(collision.seconds).distance;
  collision.axes = collisionAxes(simulation) ?? collision.axes;
  const distance = pose.distance ?? simulation.fitDistance(collision.shot);
  navigator.flyToCollision({ yaw: 0, pitch: 0, ...pose, distance }, instant);
}

/** Moves the story, the clock and the camera on by one frame. */
export function advanceCollision(simulation: Simulation, seconds: number): void {
  const { collision, rig, clock } = simulation;
  if (!collision.active) return;
  clock.set(collision.tdb);
  // The story waits for what it needs, and for the camera.
  if (isWaiting(simulation)) return;
  const { shotAt } = cameraOf(collision.story);
  if (collision.arrival) return arrive(simulation, collision.arrival);
  const before = shotAt(collision.seconds).distance;
  const looked = collisionAxes(simulation);
  if (!rig.flying) collision.advance(seconds);
  clock.set(collision.tdb);
  // The camera follows the story at once, or the ground would run away below it. Only what is left of a jump fades.
  const share = 1 - Math.exp(-seconds / CATCH_UP);
  const { distance } = shotAt(collision.seconds);
  const next = distance * (collision.shot / before) ** (1 - share);
  const factor = next / collision.shot;
  collision.shot = next;
  rig.carry(factor, collisionZoom(simulation).min);
  const wanted = collisionAxes(simulation);
  if (!looked || !wanted || rig.focusId !== COLLISION_PLACE) return;
  const left = multiply(transpose(looked), collision.axes);
  collision.axes = multiply(wanted, turnBetween(left, identity(), share));
  rig.followAxes(collision.axes);
}

/** What the scene needs to know in one frame. Null from elsewhere. */
export interface CollisionView extends CollisionMoment {
  story: CollisionStory;
  /** Angle covered by one mark in the middle of the view, radians. */
  markAngle: number;
  /** From the camera to a place, km. */
  seen: (place: Readonly<Vec3>) => Vec3;
}

export function collisionView(simulation: Simulation, markAngle: number): CollisionView | null {
  const { collision, rig } = simulation;
  if (!collision.active || collision.arrival || !cameraOf(collision.story).ready(collision.seconds))
    return null;
  return {
    ...momentOf(simulation),
    ...{ story: collision.story, markAngle },
    seen: (place) => sub([0, 0, 0], place, rig.position),
  };
}

/** Next to a collision, the orbits of the planets only show from far away. The others would hide the story. */
export function orbitStrength({ rig }: Simulation, kind: BodyDefinition['kind']): number {
  return kind === 'planet' ? ramp(Math.log10(rig.distance), 6.6, 7.4) : 0;
}

/**
 * From afar, planets are drawn larger than they are. Next to a comet or an asteroid that would look as if they were
 * close by, so there they fade away.
 * @param left how much there is to see of the sky, 0 to 1
 */
export function clearSky(simulation: Simulation, left: number): void {
  const { collision, rig, views } = simulation;
  if (!collision.active) return;
  const { story } = collision;
  const far = ramp(Math.log10(rig.distance), 5, 6.3);
  const ridden = riddenOn(simulation);
  for (const view of views.list) {
    const { id } = view.body;
    if (id !== ridden) view.presence *= left;
    if (id === 'sun' || view.enlargement <= 1) continue;
    if (story.id === 'comet' && isNamed(story, id)) continue;
    view.presence *= far;
  }
}

/** Which bodies have a name in these stories. */
export const isNamed = (story: CollisionStory, id: string): boolean =>
  cameraNames[story.id].includes(id);
const cameraNames: Readonly<Record<CollisionId, readonly string[]>> = {
  comet: ['sun', 'earth', 'jupiter', 'io', 'europa', 'ganymede', 'callisto'],
  dart: ['sun', 'mercury', 'venus', 'earth', 'mars', 'moon'],
};
