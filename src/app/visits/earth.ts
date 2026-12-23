import type { CameraPose } from '@/app/CameraRig.ts';
import { aimAtEarth, EARTH_POSE } from '@/app/earthPast.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { earthStory } from '@/core/earth/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of the Earth, from the start or from a second in it. */
export function visitEarthPast(simulation: Simulation, seconds = 0): void {
  const { earth, rig } = simulation;
  earth.seek(seconds + JUST_PAST);
  earth.playing = true;
  earth.setRate(1);
  if (useSettings.getState().earth) {
    // Back to the front, so that whatever the stage is about is in view.
    const turn = EARTH_POSE.yaw - rig.yaw;
    rig.rotate(Math.atan2(Math.sin(turn), Math.cos(turn)), EARTH_POSE.pitch - rig.pitch);
    return simulation.notify();
  }
  openStory(simulation, EARTH_POSE);
}

/** The same from a year of it, counted from today. */
export const visitEarthYear = (simulation: Simulation, moment: number): void =>
  visitEarthPast(simulation, earthStory.secondsAt(moment));

/** Shows a moment of the story from a link, and waits there. */
export function showEarthPast(
  simulation: Simulation,
  { years, hours }: NonNullable<SharedView['earth']>,
  pose: Partial<CameraPose>,
): void {
  const { earth } = simulation;
  if (hours === null) earth.setMoment(years);
  else earth.seek(earthStory.secondsAfterImpact(hours * 3600));
  earth.playing = false;
  openStory(simulation, { ...EARTH_POSE, ...pose }, true);
}

function openStory(
  simulation: Simulation,
  pose: Partial<CameraPose> & Pick<CameraPose, 'yaw' | 'pitch'>,
  instant?: boolean,
): void {
  const { earth } = simulation;
  const shot = aimAtEarth(simulation);
  earth.active = true;
  const distance = pose.distance ?? simulation.fitDistance(shot);
  visit(simulation, {
    place: { earth: true },
    fly: (navigator) => navigator.flyToEarthPast({ ...pose, distance }, instant),
  });
}
