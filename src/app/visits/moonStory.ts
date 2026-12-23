import type { CameraPose } from '@/app/CameraRig.ts';
import { MOON_POSE, moonShot } from '@/app/moonStory.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of the Moon, from its start or from a second in it. */
export function visitMoonStory(simulation: Simulation, seconds = 0): void {
  const { moonTime, rig } = simulation;
  const open = useSettings.getState().moonStory;
  moonTime.seek(seconds + JUST_PAST);
  moonTime.playing = true;
  moonTime.setRate(1);
  if (open) {
    const { yaw, pitch } = MOON_POSE;
    // Back to the usual side, so that whatever the stage is about is in view.
    const turn = yaw - rig.yaw;
    rig.rotate(Math.atan2(Math.sin(turn), Math.cos(turn)), pitch - rig.pitch);
    return simulation.notify();
  }
  openStory(simulation, MOON_POSE);
}

/** Shows a moment of the story from a link, and waits there. */
export function showMoonStory(
  simulation: Simulation,
  day: number,
  pose: Partial<CameraPose>,
): void {
  const { moonTime } = simulation;
  moonTime.setMoment(day);
  moonTime.playing = false;
  openStory(simulation, { ...MOON_POSE, ...pose }, true);
}

function openStory(
  simulation: Simulation,
  pose: Partial<CameraPose> & Pick<CameraPose, 'yaw' | 'pitch'>,
  instant?: boolean,
): void {
  const { moonTime } = simulation;
  moonTime.shot = moonShot(moonTime.seconds).distance;
  moonTime.active = true;
  const distance = pose.distance ?? simulation.fitDistance(moonTime.shot);
  visit(simulation, {
    place: { moonStory: true },
    fly: (navigator) => navigator.flyToMoonStory({ ...pose, distance }, instant),
  });
}
