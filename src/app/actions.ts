import type { CameraPose } from '@/app/CameraRig.ts';
import type { Moment } from '@/app/moments.ts';
import type { SharedView } from '@/app/shareLink.ts';
import { OVERVIEW, type Simulation } from '@/app/Simulation.ts';
import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { sub } from '@/core/math/vec3.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { useSettings } from '@/state/settings.ts';

/** Fastest clock that still lets you watch a body turn; overview speeds make it a blur. */
const CLOSE_UP_RATE = 1800;
const MOTION_DISTANCE = 13 * AU_KM;

export function focusBody(simulation: Simulation, id: string): void {
  if (!bodyById(id)) return;
  const { clock } = simulation;
  if (id !== 'sun' && Math.abs(clock.rate) > CLOSE_UP_RATE) {
    clock.setRate(Math.sign(clock.rate) * CLOSE_UP_RATE);
  }
  simulation.flyTo(id);
  useSettings.getState().setFocus(id);
  simulation.notify();
}

export type OverviewId = 'inner' | 'outer';

export function showOverview(simulation: Simulation, id: OverviewId): void {
  const distance = id === 'inner' ? OVERVIEW.distance : 88 * AU_KM;
  simulation.flyTo('sun', { ...OVERVIEW, distance: simulation.fitOverview(distance) });
  useSettings.getState().setFocus('sun');
  simulation.notify();
}

/** Sets the clock at once; the camera follows as soon as positions for the new date are loaded. */
export function visitMoment(simulation: Simulation, moment: Moment): void {
  const { clock, views } = simulation;
  clock.set(moment.tdb);
  clock.setRate(moment.rate);
  clock.playing = true;

  simulation.flyTo(moment.focus, () => {
    const pose: Partial<CameraPose> = {};
    if (moment.distance) pose.distance = simulation.fitDistance(moment.distance);
    const focus = views.get(moment.focus);
    const from = moment.seenFrom ? views.get(moment.seenFrom) : undefined;
    if (focus && from) {
      const [x, y, z] = sub([0, 0, 0], from.position, focus.position);
      pose.yaw = Math.atan2(y, x);
      pose.pitch = Math.atan2(z, Math.hypot(x, y));
    } else if (moment.focus === 'sun') {
      pose.yaw = OVERVIEW.yaw;
      pose.pitch = moment.pitch ?? OVERVIEW.pitch;
    }
    return pose;
  });
  useSettings.getState().setFocus(moment.focus);
  useSettings.getState().setMotion(moment.motion ?? null);
  simulation.notify();
}

/** Turns the Sun's motion on or off, and looks at it from the side so the trails stretch out. */
export function showMotion(simulation: Simulation, id: MotionFrameId | null): void {
  useSettings.getState().setMotion(id);
  const frame = motionFrames.find((candidate) => candidate.id === id);
  if (!frame) return;
  const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, frame.velocity);
  simulation.flyTo('sun', {
    distance: simulation.fitDistance(MOTION_DISTANCE),
    yaw: Math.atan2(y, x) + Math.PI / 2,
    pitch: 0.2,
  });
  useSettings.getState().setFocus('sun');
  simulation.clock.setRate(30 * 86_400);
  simulation.notify();
}

/** Shows a view from a link, or the opening view when the link names no body. */
export function applyView(simulation: Simulation, view: SharedView): void {
  const settings = useSettings.getState();
  settings.setMotion(view.motion);
  if (view.focus) {
    const pose: Partial<CameraPose> = {};
    if (view.distance !== null) pose.distance = view.distance;
    if (view.yaw !== null) pose.yaw = view.yaw;
    if (view.pitch !== null) pose.pitch = view.pitch;
    simulation.flyTo(view.focus, pose, true);
    settings.setFocus(view.focus);
    simulation.clock.setRate(1);
  } else {
    simulation.flyTo(
      'sun',
      () => ({ ...OVERVIEW, distance: simulation.fitOverview(OVERVIEW.distance) }),
      true,
    );
    settings.setFocus('sun');
    // At real speed the overview would look frozen.
    simulation.clock.setRate(86_400);
  }
  simulation.notify();
}
