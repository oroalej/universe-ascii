import type { Simulation } from '@/app/Simulation.ts';
import { freeClock } from '@/app/visits/freeClock.ts';
import { visit } from '@/app/visits/visit.ts';
import { apophisStory, type ApophisStageId } from '@/core/apophis/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of Apophis, from a stage on, or from some seconds after its start. */
export function visitApophis(
  simulation: Simulation,
  stage: ApophisStageId = 'rock',
  since = 0,
): void {
  const { apophis, rig } = simulation;
  if (useSettings.getState().apophis) {
    // Back to the usual side and distance.
    rig.rotate(-rig.yaw, -rig.pitch);
    rig.zoom(apophis.shot / rig.aim);
  }
  open(simulation);
  apophis.seek(apophisStory.startOf(stage) + since + JUST_PAST);
  apophis.playing = true;
  apophis.setRate(1);
  simulation.notify();
}

/** The story from a link, from where the link was copied. It waits there, unless that is the start. */
export function showApophis(simulation: Simulation, seconds: number): void {
  const { apophis } = simulation;
  open(simulation);
  apophis.seek(seconds);
  apophis.playing = seconds <= JUST_PAST;
}

function open(simulation: Simulation): void {
  if (useSettings.getState().apophis) return;
  const { apophis, clock } = simulation;
  freeClock(simulation);
  apophis.borrowClock(clock);
  apophis.active = true;
  // The camera leaves with the first frame of the story.
  visit(simulation, { place: { apophis: true, focusId: 'apophis' }, fly: () => {} });
}
