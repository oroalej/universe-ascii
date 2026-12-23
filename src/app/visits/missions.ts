import type { Simulation } from '@/app/Simulation.ts';
import { visit } from '@/app/visits/visit.ts';
import { type Mission, missions } from '@/core/missions/index.ts';

/** Just past the start of a stage, so that it is the one in view. */
const INSIDE = 1e-3;

/** The replay of a space mission, from the start of a stage on. */
export function visitMission(
  simulation: Simulation,
  story: Mission = missions[0],
  stage = story.stages[0].id,
): void {
  const i = Math.max(
    0,
    story.stages.findIndex(({ id }) => id === stage),
  );
  showMission(simulation, story);
  const { mission } = simulation;
  mission.seek(story.stageStarts[i] + INSIDE);
  mission.setRate(1);
  mission.playing = true;
  simulation.notify();
}

/** Opens the replay of a mission wherever it is. The camera then leaves by itself, see MissionCamera. */
export function showMission(simulation: Simulation, story: Mission): void {
  const { mission, missionCamera } = simulation;
  missionCamera.forget();
  mission.story = story;
  mission.active = true;
  simulation.store.prefetchMission(story.id);
  visit(simulation, {
    needs: 'satellites',
    place: { mission: story.id, focusId: story.stages[0].center },
    fly: () => {},
  });
}
