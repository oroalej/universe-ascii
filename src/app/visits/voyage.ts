import { prefersReducedMotion } from '@/app/reducedMotion.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { freeClock } from '@/app/visits/freeClock.ts';
import { visit } from '@/app/visits/visit.ts';
import { type VoyageStageId, voyageStory } from '@/core/voyage/story.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that the stage is the right one. Seconds of the story. */
const JUST_PAST = 1e-3;

/** The story of how we move through space, from a stage on. */
export function visitVoyage(simulation: Simulation, stage: VoyageStageId = 'galaxy'): void {
  const { voyage, rig } = simulation;
  if (useSettings.getState().voyage) {
    // Back to the usual side and distance.
    rig.face();
    rig.zoom(voyage.shot / rig.aim);
  }
  open(simulation);
  voyage.seek(voyageStory.startOf(stage) + JUST_PAST);
  if (prefersReducedMotion()) voyage.stand();
  voyage.playing = true;
  voyage.setRate(1);
  simulation.notify();
}

/** The story from a link, from where the link was copied. It waits there, unless that is the start. */
export function showVoyage(simulation: Simulation, seconds: number): void {
  const { voyage } = simulation;
  open(simulation);
  voyage.seek(seconds);
  voyage.stand();
  voyage.playing = seconds <= JUST_PAST;
}

function open(simulation: Simulation): void {
  if (useSettings.getState().voyage) return;
  const { voyage, clock, store, cosmos } = simulation;
  freeClock(simulation);
  voyage.borrowClock(clock);
  voyage.active = true;
  // The other galaxies, and the planets decades ago, are needed later on.
  void cosmos.load();
  store.prefetch(voyage.planetsFrom(store.start));
  // The camera leaves with the first frame of the story.
  visit(simulation, { place: { voyage: true }, fly: () => {} });
}
