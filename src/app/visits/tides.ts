import type { CameraPose } from '@/app/CameraRig.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { shotAt, TIDE_POSES } from '@/app/tides.ts';
import { visit } from '@/app/visits/visit.ts';
import { type TideId, tideStories } from '@/core/tides/index.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of a star or a moon that is torn apart, from the start or from a second in it. */
export function visitTide(simulation: Simulation, id: TideId, seconds = 0): void {
  const { tides, rig } = simulation;
  const open = useSettings.getState().tide === id;
  tides.story = tideStories[id];
  tides.seek(seconds + JUST_PAST);
  tides.playing = true;
  tides.setRate(1);
  if (open) {
    const { yaw, pitch } = TIDE_POSES[id];
    // Back to the usual side, so that whatever the stage is about is in view.
    const turn = yaw - rig.yaw;
    rig.rotate(Math.atan2(Math.sin(turn), Math.cos(turn)), pitch - rig.pitch);
    return simulation.notify();
  }
  openStory(simulation, id, TIDE_POSES[id]);
}

/** Shows a moment of a story from a link, and waits there. */
export function showTide(
  simulation: Simulation,
  { id, day }: NonNullable<SharedView['tide']>,
  pose: Partial<CameraPose>,
): void {
  const { tides } = simulation;
  tides.story = tideStories[id];
  tides.setMoment(day);
  tides.playing = false;
  openStory(simulation, id, { ...TIDE_POSES[id], ...pose }, true);
}

function openStory(
  simulation: Simulation,
  id: TideId,
  pose: Partial<CameraPose> & Pick<CameraPose, 'yaw' | 'pitch'>,
  instant?: boolean,
): void {
  const { tides } = simulation;
  tides.shot = shotAt(tides.story, tides.seconds).distance;
  tides.active = true;
  const distance = pose.distance ?? simulation.fitDistance(tides.shot);
  visit(simulation, {
    place: { tide: id },
    fly: (navigator) => navigator.flyToTide({ ...pose, distance }, instant),
  });
}
