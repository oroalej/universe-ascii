import type { CameraPose } from '@/app/CameraRig.ts';
import type { FallViewId } from '@/app/FallTime.ts';
import { FALL_POSES } from '@/app/fall.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/**
 * Your fall into the black hole of the Milky Way. With `seconds` it starts there. Without, it goes on from one view to
 * the other, or starts from the beginning.
 */
export function visitFall(
  simulation: Simulation,
  view: FallViewId = 'eyes',
  seconds?: number,
): void {
  const { fallTime, rig, navigator } = simulation;
  const open = useSettings.getState().fall;
  if (seconds !== undefined || !open) {
    fallTime.tellFor(view);
    fallTime.seek(seconds === undefined ? 0 : seconds + JUST_PAST);
    fallTime.playing = true;
    fallTime.setRate(1);
  }
  visit(simulation, {
    place: { fall: view },
    fly: () => {
      // Between two views a curtain falls. The next one moves the camera.
      if (!open) navigator.flyToFall(FALL_POSES.eyes);
      else if (open === view) rig.guide(-rig.yaw, 0, FALL_POSES[view].distance);
    },
  });
}

/** Shows a moment of the fall from a link, and waits there. */
export function showFall(
  simulation: Simulation,
  { view, seconds }: NonNullable<SharedView['fall']>,
  pose: Partial<CameraPose>,
): void {
  const { fallTime, fallStage } = simulation;
  fallTime.tellFor(view);
  fallTime.seek(seconds);
  fallTime.playing = false;
  fallStage.open(view);
  visit(simulation, {
    place: { fall: view },
    fly: (navigator) => navigator.standAtFall(view, pose),
  });
}
