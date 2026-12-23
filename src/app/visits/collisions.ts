import type { CameraPose } from '@/app/CameraRig.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { freeClock } from '@/app/visits/freeClock.ts';
import { visit } from '@/app/visits/visit.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of a comet or a spacecraft that hits something, from the start or from a second in it. */
export function visitCollision(simulation: Simulation, id: CollisionId, seconds = 0): void {
  const { collision, rig } = simulation;
  if (useSettings.getState().collision !== id) open(simulation, id, {});
  else if (!collision.arrival) {
    // Back to the usual side and distance.
    rig.face();
    rig.zoom(simulation.fitDistance(collision.shot) / rig.aim);
  }
  collision.seek(seconds + JUST_PAST);
  collision.playing = true;
  collision.setRate(1);
  simulation.notify();
}

/** Shows a moment of a story from a link, and waits there, unless that is the start. */
export function showCollision(
  simulation: Simulation,
  { id, seconds }: NonNullable<SharedView['collision']>,
  pose: Partial<CameraPose>,
): void {
  const { collision } = simulation;
  open(simulation, id, pose, true);
  collision.seek(seconds);
  collision.playing = seconds <= JUST_PAST;
}

function open(
  simulation: Simulation,
  id: CollisionId,
  pose: Partial<CameraPose>,
  instant?: boolean,
): void {
  const { collision, clock } = simulation;
  // Another story may still hold the clock, or the other one of these.
  freeClock(simulation);
  collision.story = collisionStories[id];
  collision.borrowClock(clock);
  collision.active = true;
  // The camera leaves as soon as it is known where to.
  collision.arrival = { pose, instant };
  visit(simulation, { place: { collision: id }, fly: () => {} });
}
