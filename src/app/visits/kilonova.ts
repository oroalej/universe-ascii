import type { CameraPose } from '@/app/CameraRig.ts';
import { HOST_POSE, KILONOVA_POSE, kilonovaShot } from '@/app/kilonova.ts';
import type { SharedView } from '@/app/shareLink.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { EVENT } from '@/core/kilonova/event.ts';
import { DAY, kilonovaStory, startOf } from '@/core/kilonova/story.ts';
import { useSettings } from '@/state/settings.ts';

/** From close by, or as a point of light in its galaxy. */
export type KilonovaViewId = 'crash' | 'telescopes';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;
/** The light is out of sight again after this many days. */
const LIGHT_ENDS = 14 * DAY;

/** The story of the two neutron stars, from the start or from a second in it. */
export function visitKilonova(
  simulation: Simulation,
  id: KilonovaViewId = 'crash',
  seconds?: number,
): void {
  const { kilonova, rig } = simulation;
  const { kilonova: open, look } = useSettings.getState();
  const changes = !open || look !== id;
  if (seconds !== undefined) kilonova.seek(seconds + JUST_PAST);
  else if (!open) kilonova.now();
  // From afar there is nothing to see before it shines.
  if (id === 'telescopes' && seconds === undefined) {
    const { moment } = kilonova;
    if (moment < 0 || moment > LIGHT_ENDS) kilonova.setMoment(0.5 * EVENT.found * DAY);
  }
  kilonova.playing = true;
  kilonova.setRate(1);
  if (changes) return openKilonova(simulation, id, {});
  if (id === 'crash') {
    // Back to the usual side, so that whatever the stage is about is in view.
    const turn = KILONOVA_POSE.yaw - rig.yaw;
    rig.rotate(Math.atan2(Math.sin(turn), Math.cos(turn)), KILONOVA_POSE.pitch - rig.pitch);
  }
  simulation.notify();
}

/** The start of a stage, in the view that is open. */
export function visitKilonovaStage(simulation: Simulation, stage: number): void {
  const { kilonova, look } = useSettings.getState();
  const { id } = kilonovaStory.stages[stage];
  const shines = kilonova && look === 'telescopes' && (id === 'blue' || id === 'red');
  visitKilonova(simulation, shines ? 'telescopes' : 'crash', startOf(id));
}

/** Shows a moment of the story from a link, and waits there. */
export function showKilonova(
  simulation: Simulation,
  view: SharedView,
  pose: Partial<CameraPose>,
): void {
  const { kilonova } = simulation;
  if (view.seconds === null) kilonova.now();
  else kilonova.setMoment(view.seconds);
  kilonova.playing = false;
  openKilonova(simulation, view.look === 'telescopes' ? 'telescopes' : 'crash', pose, true);
}

function openKilonova(
  simulation: Simulation,
  id: KilonovaViewId,
  pose: Partial<CameraPose>,
  instant?: boolean,
): void {
  const { kilonova } = simulation;
  kilonova.shot = kilonovaShot(kilonova.seconds).distance;
  kilonova.active = true;
  const usual =
    id === 'crash'
      ? { ...KILONOVA_POSE, distance: simulation.fitDistance(kilonova.shot) }
      : { ...HOST_POSE, distance: simulation.fitDistance(HOST_POSE.distance) };
  visit(simulation, {
    place: { kilonova: true, look: id },
    fly: (navigator) => navigator.flyToKilonova(id, { ...usual, ...pose }, instant),
  });
}
