import type { CameraPose } from '@/app/CameraRig.ts';
import { holdClock, REACH_PLACE, reachAngles, reachShot, releaseClock } from '@/app/reach.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { leaveTrip } from '@/app/trip.ts';
import { visit } from '@/app/visits/visit.ts';
import { copy, length } from '@/core/math/vec3.ts';
import { seenDate, type Watcher } from '@/core/reach/watchers.ts';
import { type ReachId, useSettings } from '@/state/settings.ts';

/** Fast enough to see the Earth turn. */
const TURNING_RATE = 1800;
/** All of the Earth, with some room, km. */
const EARTH_VIEW = 27_000;

interface ReachVisit {
  playing?: boolean;
  /** What a link says about the camera. */
  pose?: Partial<CameraPose>;
  instant?: boolean;
}

/** The story of how far our light and our radio waves reach, from some seconds into it on. */
export function visitReach(
  simulation: Simulation,
  id: ReachId,
  seconds = 0,
  { playing = true, pose = {}, instant }: ReachVisit = {},
): void {
  const { reach, rig, drift } = simulation;
  const open = useSettings.getState().reach;
  const same = open === id && !rig.flying && !instant;
  if (!same) reach.id = id;
  reach.setRate(1);
  // Just past the start of a stage, so that it is the right one.
  reach.seek(seconds > 0 ? seconds + 1e-3 : 0);
  reach.playing = playing;
  if (same) return simulation.notify();
  // The light leaves on the date that was on the clock, before any other story took it over.
  simulation.birthday.giveClockBack(simulation.clock);
  leaveTrip(simulation);
  releaseClock(simulation);
  drift.now();
  simulation.refresh();
  const earth = simulation.views.get('earth');
  if (earth?.available) copy(reach.origin, earth.position);
  reach.lightTimes.clear();
  holdClock(simulation);
  reach.active = true;
  reach.shot = reachShot(id, reach.seconds);
  reach.filmed = reach.seconds;
  reach.turned = reachAngles(id, reach.seconds);
  const full = { ...reach.turned, distance: simulation.fitDistance(reach.shot), ...pose };
  visit(simulation, {
    place: { reach: id, focusId: REACH_PLACE },
    fly: (navigator) => navigator.flyToReach(full, instant),
  });
}

/** The Earth as they see it now from a star: from its direction, on the day when the light left. */
export function lookBackFrom(simulation: Simulation, star: Watcher): void {
  visit(simulation, {
    clock: { date: seenDate(star, simulation.reach.todayTdb), rate: TURNING_RATE, playing: true },
    place: { focusId: 'earth', seenFrom: star.id },
    fly: (navigator) =>
      navigator.flyTo('earth', {
        ...towardsStar(star),
        distance: simulation.fitDistance(EARTH_VIEW),
      }),
  });
}

/** Yaw and pitch for a camera between the Earth and a star. */
export const towardsStar = ({ position }: Watcher): Pick<CameraPose, 'yaw' | 'pitch'> => ({
  yaw: Math.atan2(position[1], position[0]),
  pitch: Math.asin(position[2] / length(position)),
});
