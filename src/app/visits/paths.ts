import type { CameraPose } from '@/app/CameraRig.ts';
import { currentOrbit } from '@/app/orbits.ts';
import { describePaths, moonReach, outerMoon } from '@/app/paths.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { SPEEDS, speedIndex } from '@/app/speeds.ts';
import { visit } from '@/app/visits/visit.ts';
import { AU_KM, SECONDS_PER_DAY } from '@/core/constants.ts';
import { ICRF_TO_ECLIPTIC } from '@/core/math/frames.ts';
import { apply } from '@/core/math/mat3.ts';
import { add, type Vec3 } from '@/core/math/vec3.ts';
import { motionFrames, type MotionFrameId } from '@/core/physics/solarMotion.ts';
import { useSettings } from '@/state/settings.ts';

/** What to follow while everything moves: the planets, one planet's moons, or the Sun. */
export type PathTarget = 'planets' | 'wobble' | { system: string };

/** The Sun's loops around the centre of mass are up to three solar radii wide. */
const DISTANCE = { planets: 11 * AU_KM, wobble: 7e6 };
/** Earth takes two seconds to go around the Sun, and Jupiter 24. */
const RATE = { planets: 180 * SECONDS_PER_DAY, wobble: 365.25 * SECONDS_PER_DAY };
/** View of a planet's moons, in distances of the outermost large one. */
const MOON_VIEW = 4.8;
/** The outermost large moon takes about this many seconds per orbit. */
const MOON_SECONDS = 10;

/** Shows the paths of everything in one part of the solar system. */
export function followPaths(simulation: Simulation, target: PathTarget, instant?: boolean): void {
  const motion = useSettings.getState().motion ?? 'galaxy';
  const system = typeof target === 'object' ? target.system : null;
  const focusId = system ?? 'sun';
  const reach = () =>
    typeof target === 'object'
      ? moonReach(simulation, target.system) * MOON_VIEW
      : DISTANCE[target];
  const rate = typeof target === 'object' ? moonRate(simulation, target.system) : RATE[target];
  // Far-off positions may still be loading, so the pose is worked out on departure.
  const pose = () => ({
    ...sideView(simulation, system),
    distance: simulation.fitDistance(reach()),
  });
  visit(simulation, {
    clock: { rate, playing: true },
    place: { motion, focusId },
    fly: (navigator) => navigator.flyTo(focusId, pose, instant),
  });
}

function moonRate(simulation: Simulation, system: string): number {
  const moon = outerMoon(system);
  const orbit = moon && currentOrbit(simulation, moon);
  const seconds = (orbit?.periodDays ?? 10) * SECONDS_PER_DAY;
  return SPEEDS[speedIndex(seconds / MOON_SECONDS)].rate;
}

/** Looks across the direction of travel, so that the trails stretch out to the side. */
function sideView(
  simulation: Simulation,
  system: string | null,
): Pick<CameraPose, 'yaw' | 'pitch'> {
  const { motion } = useSettings.getState();
  const frame = motionFrames.find((candidate) => candidate.id === motion);
  const velocity: Vec3 = [...(frame?.velocity ?? [1, 0, 0])];
  const own = system && simulation.snapshot.get(system);
  if (own) add(velocity, velocity, own.velocity);
  const [x, y] = apply([0, 0, 0], ICRF_TO_ECLIPTIC, velocity);
  return { yaw: Math.atan2(y, x) + Math.PI / 2, pitch: 0.2 };
}

/** Changes what the motion is measured against, and turns the camera to match. */
export function setMotionFrame(simulation: Simulation, id: MotionFrameId): void {
  useSettings.getState().setMotion(id);
  followPaths(simulation, describePaths(simulation, id, false)?.subject ?? 'planets');
}

/** Switches between the paths of the planets and still orbits around a still Sun. */
export function toggleMotion(simulation: Simulation): void {
  const { motion, setMotion } = useSettings.getState();
  if (motion === null) return followPaths(simulation, 'planets');
  setMotion(null);
  simulation.notify();
}
