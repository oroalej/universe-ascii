import type { CameraPose } from '@/app/CameraRig.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { hasPositions, VISITOR_PLACE, visitorPose } from '@/app/visitors.ts';
import { visit } from '@/app/visits/visit.ts';
import { visitById, type VisitId } from '@/core/visitors/index.ts';
import { useSettings } from '@/state/settings.ts';

/** Just past the start of a stage, so that it is the right one. */
const JUST_PAST = 1e-3;

interface VisitorVisit {
  playing?: boolean;
  /** What a link says about the camera. */
  pose?: Partial<CameraPose>;
  instant?: boolean;
}

/** The story of the visitors from other stars, from some seconds into one of its parts on. */
export function visitVisitors(
  simulation: Simulation,
  id: VisitId = 'together',
  seconds = 0,
  { playing = true, pose = {}, instant }: VisitorVisit = {},
): void {
  const { visitors, clock, rig } = simulation;
  const same = useSettings.getState().visitor === id && !rig.flying && !instant;
  if (!same) visitors.story = visitById(id);
  visitors.setRate(1);
  visitors.seek(seconds > 0 ? seconds + JUST_PAST : 0);
  visitors.playing = playing;
  if (same) return simulation.notify();
  visit(simulation, {
    place: { visitor: id, focusId: followedBody(id) },
    fly: (navigator) => {
      visitors.borrowClock(clock);
      visitors.active = true;
      clock.set(visitors.tdb);
      simulation.refresh();
      const full = visitorPose(simulation);
      visitors.shot = full.distance;
      visitors.filmed = visitors.seconds;
      visitors.behind = 0;
      visitors.linked = pose.distance !== undefined && !hasPositions(simulation);
      visitors.turned = { yaw: full.yaw, pitch: full.pitch };
      navigator.flyToVisitors(VISITOR_PLACE, { ...full, ...pose }, instant);
    },
  });
}

/** Names and orbits are those that belong to this body. */
const followedBody = (id: VisitId): string => (id === 'together' ? 'sun' : id);
