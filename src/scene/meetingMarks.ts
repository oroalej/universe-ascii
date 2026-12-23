import { meetingStars, type MeetingView } from '@/app/meeting.ts';
import { ramp } from '@/app/winds.ts';
import {
  isOne,
  type MemberId,
  memberAt,
  MEMBERS,
  MILKY_WAY_STARS,
  starAt,
  starFrames,
  STAR_COUNT,
  type StarTracks,
  wayToAndromeda,
} from '@/core/galaxy/meeting.ts';
import { cross, distance, lerp, normalize, type Vec3 } from '@/core/math/vec3.ts';
import { farAway } from '@/ui/format.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';
import { LIGHT_YEAR_KM } from '@/core/stars/position.ts';

const NAMES: Record<MemberId, string> = {
  'milky-way': 'Milky Way',
  andromeda: 'Andromeda',
  triangulum: 'Triangulum Galaxy',
  lmc: 'Large Magellanic Cloud',
};
const memberMark = (id: MemberId): string => `meeting-${id}`;
const ONE = 'meeting-one';
const APART = 'meeting-apart';
const TAIL = 'meeting-tail';
const SUN = 'meeting-sun';

/** Circles around the middle of both to read distances from, light-years. */
const RINGS = [100_000, 250_000, 500_000, 1_000_000, 2_000_000];
export const LIGHT_YEARS_PER_KPC = KPC_KM / LIGHT_YEAR_KM;
export const meetingRings = RINGS.map((lightYears) => ({
  id: `meeting-ring-${lightYears}`,
  label: `${lightYears.toLocaleString('en-US')} light-years`,
  /** kpc */
  radius: lightYears / LIGHT_YEARS_PER_KPC,
}));

export const meetingMarks: readonly { id: string; label: string }[] = [
  ...MEMBERS.map((id) => ({ id: memberMark(id), label: NAMES[id] })),
  { id: ONE, label: 'Milky Way and Andromeda, one galaxy' },
  { id: APART, label: '' },
  { id: TAIL, label: 'Tail of stars' },
  { id: SUN, label: 'A star like the Sun' },
  ...meetingRings,
];

/** Axes of the plane of the circles: along the line between the galaxies today, and level across it. */
const RING_AXES: readonly [Vec3, Vec3] = (() => {
  const along = normalize([0, 0, 0], wayToAndromeda);
  const across = cross([0, 0, 0], [0, 0, 1], along);
  return [along, normalize(across, across)];
})();
export const onRing = (radius: number, angle: number): Vec3 =>
  RING_AXES[0].map(
    (value, i) => radius * (Math.cos(angle) * value + Math.sin(angle) * RING_AXES[1][i]),
  ) as Vec3;

/** Circles are only of use while they are about as large as the view. */
export const ringStrength = (radius: number, away: number): number =>
  ramp(radius / away, [0.08, 0.16]) * (1 - ramp(radius / away, [0.8, 1.3]));

/** The way between the two has room for a name above this distance, kpc. */
const ROOM = 45;

/** Whether the stars follow the simulation, and do not only turn with their galaxy. */
export const isSimulated = ({ outcome, myr }: MeetingView): boolean =>
  outcome.id === 'merge' && myr >= starFrames.times[0];

/** When the tails show best, and which star of Andromeda marks one of them. */
const TAILS = { from: 4950, best: 5250, to: 5850 };
let tailStar: number | null = null;
function starInTail(tracks: StarTracks): number {
  if (tailStar === null) {
    const middle = memberAt('merge', 1, TAILS.best);
    const far = Array.from({ length: STAR_COUNT - MILKY_WAY_STARS }, (_, i) => {
      const star = MILKY_WAY_STARS + i;
      return [star, distance(starAt(tracks, star, TAILS.best), middle)] as const;
    }).sort((a, b) => b[1] - a[1]);
    tailStar = far[Math.floor(far.length * 0.02)][0];
  }
  return tailStar;
}

/** The first of the stars like the Sun ends up as far out as half of them do. */
export const EXAMPLE_SUN = 0;

export interface MeetingMark {
  id: string;
  /** kpc from the middle, on galactic axes. */
  at: Vec3;
  text?: string;
  /** Whether its name has to stand clear of a whole galaxy. */
  wide?: boolean;
}

/** What gets a name, the most important first. */
export function locateMeetingMarks(view: MeetingView): MeetingMark[] {
  const { outcome, myr } = view;
  const marks: MeetingMark[] = [];
  const [ours, theirs] = [memberAt(outcome.id, 0, myr), memberAt(outcome.id, 1, myr)];
  const one = isOne(outcome, myr);
  if (one) marks.push({ id: ONE, at: ours, wide: true });
  else
    marks.push(
      { id: memberMark('milky-way'), at: ours, wide: true },
      { id: memberMark('andromeda'), at: theirs, wide: true },
    );
  const apart = distance(ours, theirs);
  if (!one && apart > ROOM) {
    const at = lerp([0, 0, 0], ours, theirs, 0.5);
    marks.push({ id: APART, at, text: `${farAway(apart * KPC_KM)} apart` });
  }
  const tracks = isSimulated(view) ? meetingStars() : null;
  if (tracks) {
    marks.push({ id: SUN, at: starAt(tracks, EXAMPLE_SUN, myr) });
    if (myr > TAILS.from && myr < TAILS.to) {
      marks.push({ id: TAIL, at: starAt(tracks, starInTail(tracks), myr) });
    }
  }
  for (const member of [2, 3]) {
    if (myr < outcome.ends[member]) {
      marks.push({ id: memberMark(MEMBERS[member]), at: memberAt(outcome.id, member, myr) });
    }
  }
  return marks;
}
