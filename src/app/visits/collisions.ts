import type { CameraPose } from '@/app/CameraRig.ts';
import { cameraOf, collisionAxes } from '@/app/collisions/index.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { collisionStories } from '@/core/collisions/index.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of a comet or a spacecraft that hits something, from the start or from a second in it. */
export function visitCollision(simulation: Simulation, id: CollisionId, seconds = 0): void {
  const { collision, rig } = simulation;
  const open = useSettings.getState().collision === id;
  collision.story = collisionStories[id];
  collision.seek(seconds + JUST_PAST);
  collision.playing = true;
  collision.setRate(1);
  if (!open) return openStory(simulation, id, {});
  // Back to the usual side and distance.
  rig.rotate(-rig.yaw, -rig.pitch);
  rig.zoom(simulation.fitDistance(collision.shot) / rig.aim);
  simulation.notify();
}

/** Shows a moment of a story from a link, and waits there. */
export function showCollision(
  simulation: Simulation,
  { id, seconds }: NonNullable<SharedView['collision']>,
  pose: Partial<CameraPose>,
): void {
  const { collision } = simulation;
  collision.story = collisionStories[id];
  collision.seek(seconds);
  collision.playing = seconds <= JUST_PAST;
  openStory(simulation, id, pose, true);
}

function openStory(
  simulation: Simulation,
  id: CollisionId,
  pose: Partial<CameraPose>,
  instant?: boolean,
): void {
  const { collision, clock } = simulation;
  // Another story may still hold the clock.
  simulation.birthday.giveClockBack(clock);
  collision.borrowClock(clock);
  clock.set(collision.tdb);
  collision.shot = cameraOf(collision.story).shotAt(collision.seconds).distance;
  collision.active = true;
  collision.axes = collisionAxes(simulation) ?? collision.axes;
  const distance = pose.distance ?? simulation.fitDistance(collision.shot);
  visit(simulation, {
    place: { collision: id },
    fly: (navigator) => navigator.flyToCollision({ yaw: 0, pitch: 0, ...pose, distance }, instant),
  });
}
