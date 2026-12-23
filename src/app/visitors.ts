import type { CameraPose } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { shotDistance, visitorShot } from '@/app/visitorShots.ts';
import { AU_KM, DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import { copy, distance, lerp, type Vec3 } from '@/core/math/vec3.ts';
import { followed, type VisitorId } from '@/core/visitors/index.ts';

/** The camera circles a point between the visitor and the Sun. */
export const VISITOR_PLACE = 'visitor-place';
/** Closest and farthest view, km: near the smallest of them, and 4000 times as far as the Sun. */
export const VISITOR_ZOOM = { min: 0.15, max: 6e11 };

/** The visitor that the story is about at the moment, or null while it is about all of them. */
export const visitorInView = ({ visitors }: Simulation): VisitorId | null =>
  visitors.active ? followed(visitors.story.id) : null;

/** What the camera should do at the place that the story is at, before the user moves it. */
export function visitorPose(simulation: Simulation): CameraPose {
  const { visitors, views } = simulation;
  const shot = visitorShot(visitors.story.id, visitors.seconds);
  const id = followed(visitors.story.id);
  const [sun, own] = [views.get('sun'), id && views.get(id)];
  // Any distance will do until the real one is there.
  const fromSun = sun && own?.available ? distance(own.position, sun.position) : AU_KM;
  return {
    yaw: shot.yaw,
    pitch: shot.pitch,
    distance: simulation.fitDistance(shotDistance(shot, fromSun)),
  };
}

/** Whether everything has arrived that says where the visitor is at this moment of the story. */
export function hasPositions({ visitors, store }: Simulation): boolean {
  const id = followed(visitors.story.id);
  return store.hasPlanets(visitors.tdb) && !(id && store.isWaitingFor(id));
}

/** Seconds in which the camera makes up most of a jump to another part of the story. */
const CATCH_UP = 0.6;
/** More seconds of the story than this in one frame are a jump. */
const JUMP = 0.5;
/** After a jump the camera comes in or backs out by at most this factor. */
const LAST_BIT = 2.2;

/** Files of the planets cover 25 years or more. */
const PREFETCH_DAYS = 20 * DAYS_PER_JULIAN_YEAR;

/** Moves the story, the clock and the camera on by one frame. */
export function advanceVisitors(simulation: Simulation, seconds: number): void {
  const { visitors, rig, clock, store } = simulation;
  if (!visitors.active) return;
  for (const { start, end } of visitors.story.stages) {
    for (let tdb = start; tdb < end; tdb += PREFETCH_DAYS) store.prefetch(tdb);
    store.prefetch(end);
  }
  const placed = hasPositions(simulation);
  if (placed && !rig.flying) visitors.advance(seconds);
  clock.set(visitors.tdb);
  if (visitors.linked) {
    if (!placed) return;
    simulation.refresh();
    visitors.shot = visitorPose(simulation).distance;
    visitors.linked = false;
  }
  const jumped = Math.abs(visitors.seconds - visitors.filmed) > JUMP;
  // The distance depends on where the visitor is.
  if (jumped) simulation.refresh();
  const { yaw, pitch, distance: wanted } = visitorPose(simulation);
  if (jumped) {
    visitors.behind = 1;
    const near = Math.min(wanted * LAST_BIT, Math.max(wanted / LAST_BIT, visitors.shot));
    rig.carry(near / visitors.shot, VISITOR_ZOOM.min);
    visitors.shot = near;
  }
  visitors.behind *= Math.exp(-seconds / CATCH_UP);
  const next = wanted * (visitors.shot / wanted) ** visitors.behind;
  rig.carry(next / visitors.shot, VISITOR_ZOOM.min);
  visitors.shot = next;
  visitors.filmed = visitors.seconds;
  rig.rotate(yaw - visitors.turned.yaw, pitch - visitors.turned.pitch);
  visitors.turned = { yaw, pitch };
  if (jumped && !rig.flying) rig.settle();
}

/** How far from the visitor the camera may look, in distances of the camera. */
const MOST_ASIDE = 0.28;

/** The point that the camera circles, for the date on the clock. */
export function locateVisitorPlace({ visitors, views }: Simulation, out: Vec3): boolean {
  const sun = views.get('sun');
  const id = followed(visitors.story.id);
  const own = views.get(id ?? 'sun');
  if (!sun?.available || !own?.available) return false;
  const shot = visitorShot(visitors.story.id, visitors.seconds);
  const fromSun = distance(own.position, sun.position);
  if (!id || fromSun === 0) {
    copy(out, sun.position);
    return true;
  }
  // From close by, the visitor stays in view: the point never gets further from it than this.
  const most = MOST_ASIDE * shotDistance(shot, fromSun);
  const aside = shot.sun * fromSun;
  lerp(
    out,
    own.position,
    sun.position,
    aside / fromSun / Math.hypot(1, (aside / most) ** 2) ** 0.5,
  );
  return true;
}
