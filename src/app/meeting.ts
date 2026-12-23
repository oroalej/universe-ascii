import type { CameraPose } from '@/app/CameraRig.ts';
import { dataUrl, fetchPacked } from '@/app/data.ts';
import { inBackground } from '@/app/background.ts';
import { locateInGalaxy } from '@/app/galaxy.ts';
import { meetingStrength } from '@/app/MeetingTime.ts';
import type { Simulation } from '@/app/Simulation.ts';
import { ramp } from '@/app/winds.ts';
import { DEG } from '@/core/constants.ts';
import { apartAt, MEETING_ORIGIN, type Outcome, type StarTracks } from '@/core/galaxy/meeting.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';

/** The place that the camera circles there: the centre of mass of the two galaxies. */
export const MEETING_PLACE = 'milky-way-and-andromeda';
export const MEETING_POSITION: Readonly<Vec3> = locateInGalaxy(MEETING_ORIGIN as Vec3);

/** km */
export const MEETING_ZOOM = { min: 12 * KPC_KM, max: 6000 * KPC_KM };

/** From here Andromeda shows its face, and the two come together from the left and the right. */
const START = { yaw: 12 * DEG, pitch: 0.46 };
/** The camera slowly circles them, radians per second. */
const SWEEP = 0.45 * DEG;

/** While the two meet for the first time, the camera comes closer, millions of years from today. */
const CLOSER = { from: 4400, to: 4750 };
/** The shells around the new galaxy reach further out than its bright part. */
const SHELLS = { from: [5900, 6200], to: [6700, 7400] };
/** How far away the camera has to be to hold both galaxies and their tails, kpc. */
const holding = (outcome: Outcome, myr: number): number => {
  const apart = apartAt(outcome.id, myr);
  // From the first pass on, there is more to see close up.
  const closer = outcome.id === 'merge' ? ramp(myr, [CLOSER.from, CLOSER.to]) : 0;
  const shells =
    outcome.id === 'merge' ? ramp(myr, SHELLS.from) * (1 - 0.6 * ramp(myr, SHELLS.to)) : 0;
  return 135 - 70 * closer + 45 * shells + (1.3 + 0.75 * closer) * apart;
};
/** Half the time over which the camera evens out how it moves in and out, millions of years. */
const EVEN = 130;

/** Follows the galaxies calmly: it does not hurry in and out with every pass. */
export function shotOf(outcome: Outcome, myr: number): number {
  let sum = 0;
  for (let i = -3; i <= 3; i++) {
    sum += holding(outcome, Math.min(outcome.end, Math.max(0, myr + (i / 3) * EVEN)));
  }
  return (sum / 7) * KPC_KM;
}

export const meetingPose = (simulation: Simulation): CameraPose => ({
  ...START,
  yaw: START.yaw + SWEEP * simulation.meetingTime.seconds,
  distance: simulation.fitDistance(
    shotOf(simulation.meetingTime.outcome, simulation.meetingTime.myr),
  ),
});

/** Moves the camera along with the story, until someone takes over. */
export function guideMeeting(simulation: Simulation, realSeconds: number): void {
  const { rig, meetingTime } = simulation;
  if (!rig.guided || rig.flying) return;
  const turn = meetingTime.playing ? SWEEP * meetingTime.rate * realSeconds : 0;
  const { distance } = meetingPose(simulation);
  rig.guide(turn, START.pitch, distance);
}

export interface MeetingView {
  strength: number;
  outcome: Outcome;
  myr: number;
  /** The camera, kpc from the middle on ecliptic axes. */
  eye: Vec3;
}

/** Null while the story is not in view. */
export function meetingView(simulation: Simulation): MeetingView | null {
  const strength = meetingStrength(simulation);
  if (strength === 0) return null;
  const { rig, meetingTime } = simulation;
  const eye = rig.position.map((km, i) => (km - MEETING_POSITION[i]) / KPC_KM) as Vec3;
  return { strength, outcome: meetingTime.outcome, myr: meetingTime.myr, eye };
}

let stars: StarTracks | null = null;
let loading: Promise<void> | null = null;

/** The simulated stars, once they are here. */
export const meetingStars = (): StarTracks | null => stars;

/** Loads them, once. */
export function loadMeetingStars(): Promise<void> {
  loading ??= fetchPacked(dataUrl('meeting/stars.bin'))
    .then((bytes) => inBackground('meetingStars', new Uint8Array(bytes)))
    .then((tracks) => void (stars = tracks))
    .catch((error: unknown) => {
      loading = null;
      console.warn('Could not load the stars of the two galaxies', error);
    });
  return loading;
}
