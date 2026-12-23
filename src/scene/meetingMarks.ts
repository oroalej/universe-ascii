import { GALACTIC_TO_ECLIPTIC } from '@/app/galaxy.ts';
import { meetingStars, type MeetingView } from '@/app/meeting.ts';
import { ramp } from '@/app/winds.ts';
import {
  birthRateAt,
  FIRST_GAS,
  isOne,
  type MemberId,
  memberAt,
  MEMBERS,
  MILKY_WAY_STARS,
  starAt,
  starFrames,
  type StarTracks,
  wayToAndromeda,
} from '@/core/galaxy/meeting.ts';
import { applyTranspose } from '@/core/math/mat3.ts';
import { cross, distance, length, lerp, normalize, sub, type Vec3 } from '@/core/math/vec3.ts';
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
const BURST = 'meeting-burst';
const SUN = 'meeting-sun';

/** Masses as in Schiavi et al. 2020. */
const HOLES = [
  { id: 'meeting-hole-0', label: 'Black hole, 4 million Suns' },
  { id: 'meeting-hole-1', label: 'Black hole, 140 million Suns' },
];

/** Shapes made of stars that have been pulled out of their galaxy, each named at one of its stars. */
interface Debris {
  id: string;
  label: string;
  /** When it shows, and the time at which its star is chosen, millions of years. */
  from: number;
  best: number;
  to: number;
  /** Which stars it is made of at its best. Its name goes to the one with the most others around it. */
  has: (star: Vec3, ours: Vec3, theirs: Vec3) => boolean;
  /** Whether it is made of the stars of the Milky Way. */
  ours: boolean;
}
const within = (value: number, [from, to]: readonly [number, number]): boolean =>
  value > from && value < to;
/** kpc from the middle of its own galaxy, away from the other one. */
const TAIL = [38, 75] as const;
const DEBRIS: readonly Debris[] = [
  {
    ...{ id: 'meeting-bridge', label: 'Bridge of stars and gas', ours: false },
    ...{ from: 4850, best: 4950, to: 5080 },
    // Half way between the middles.
    has: (star, ours, theirs) => distance(star, lerp([0, 0, 0], ours, theirs, 0.5)) < 14,
  },
  {
    ...{ id: 'meeting-tail-0', label: 'Tail of the Milky Way', ours: true },
    ...{ from: 4920, best: 5100, to: 5310 },
    has: (star, ours, theirs) =>
      within(distance(star, ours), TAIL) && distance(star, theirs) > distance(ours, theirs) + 15,
  },
  {
    ...{ id: 'meeting-tail-1', label: 'Tail of Andromeda', ours: false },
    ...{ from: 4920, best: 5100, to: 5310 },
    has: (star, ours, theirs) =>
      within(distance(star, theirs), TAIL) && distance(star, ours) > distance(ours, theirs) + 15,
  },
  {
    ...{ id: 'meeting-shell', label: 'Shell: here stars turn back', ours: false },
    ...{ from: 6100, best: 6300, to: 6900 },
    has: (star, ours) => within(distance(star, ours), [32, 48]),
  },
];
const DEBRIS_NAMES = DEBRIS.map(({ id, label }) => ({ id, label }));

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
  ...DEBRIS_NAMES,
  { id: BURST, label: 'Gas piles up, many stars are born' },
  ...HOLES,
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

/** The black holes have their names up to this distance of the camera, kpc. */
const CLOSE = 60;
/** The way between the two has room for a name above this distance, kpc. */
const ROOM = 45;

/** Names of faint shapes stay off the bright part of the new galaxy, kpc. */
const BRIGHT = 28;
/** How far a place is from a middle as the camera sees it, kpc. */
function beside(at: Vec3, middle: Vec3, { eye }: MeetingView): number {
  const towards = applyTranspose([0, 0, 0], GALACTIC_TO_ECLIPTIC, eye);
  const away = sub([0, 0, 0], at, middle);
  return length(cross(away, away, normalize(towards, towards)));
}

/** Whether the stars follow the simulation, and do not only turn with their galaxy. */
export const isSimulated = ({ outcome, myr }: MeetingView): boolean =>
  outcome.id === 'merge' && myr >= starFrames.times[0];

/** How close others have to be to count as company, kpc. */
const COMPANY = 6;
/** The largest group of places close together, around the first of them. */
function mostCrowded(places: readonly Vec3[]): Vec3[] {
  let most: Vec3[] = [];
  for (const at of places) {
    const close = places.filter((other) => other !== at && distance(at, other) < COMPANY);
    if (close.length >= most.length) most = [at, ...close];
  }
  return most;
}

const chosen = new Map<string, number | null>();
/** The star that a shape has its name at, if it has any stars. */
function starOf({ id, best, has, ours }: Debris, tracks: StarTracks): number | null {
  const known = chosen.get(id);
  if (known !== undefined) return known;
  const middles = [memberAt('merge', 0, best), memberAt('merge', 1, best)] as const;
  const [first, end] = ours ? [0, MILKY_WAY_STARS] : [MILKY_WAY_STARS, FIRST_GAS];
  const stars = new Map<Vec3, number>();
  for (let star = first; star < end; star++) {
    const at = starAt(tracks, star, best);
    if (has(at, ...middles)) stars.set(at, star);
  }
  // A few hundred are enough to find where most of them are.
  const every = Math.ceil(stars.size / 400);
  const [at] = mostCrowded([...stars.keys()].filter((_, i) => i % every === 0));
  const star = (at && stars.get(at)) ?? null;
  chosen.set(id, star);
  return star;
}

/** Suns a year above which the birth of stars is worth a name. */
const MANY_BIRTHS = 6;
/** Newborn stars count for this long, millions of years. */
const NEWBORN = 30;
/** Where most stars are being born. */
function birthplace(tracks: StarTracks, myr: number): Vec3 | null {
  const places: Vec3[] = [];
  for (const [i, birth] of tracks.births.entries()) {
    if (birth > myr - NEWBORN && birth <= myr) places.push(starAt(tracks, FIRST_GAS + i, myr));
  }
  const group = mostCrowded(places);
  if (group.length === 0) return null;
  return [0, 1, 2].map(
    (axis) => group.reduce((sum, at) => sum + at[axis], 0) / group.length,
  ) as Vec3;
}

/** The black holes get a mark from the time that the galaxies are close, until they are one. */
export const hasBlackHoles = ({ outcome, myr }: MeetingView): boolean =>
  outcome.id === 'merge' && myr >= outcome.stages[1].start && !isOne(outcome, myr);

/** The first of the stars like the Sun ends up as far out as half of them do. */
export const EXAMPLE_SUN = 0;

export interface MeetingMark {
  id: string;
  /** kpc from the middle, on galactic axes. */
  at: Vec3;
  text?: string;
  /** Whether its name has to stand clear of a whole galaxy. */
  wide?: boolean;
  /** For a name that is not beside its place, because another one is there. */
  side?: 'left' | 'below';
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
    for (const shape of DEBRIS) {
      if (myr < shape.from || myr > shape.to) continue;
      const star = starOf(shape, tracks);
      const at = star !== null && starAt(tracks, star, myr);
      if (at && (!one || beside(at, ours, view) > BRIGHT)) marks.push({ id: shape.id, at });
    }
    const busy = birthRateAt(myr) > MANY_BIRTHS ? birthplace(tracks, myr) : null;
    if (busy) marks.push({ id: BURST, at: busy, wide: true, side: 'left' });
  }
  if (hasBlackHoles(view) && length(view.eye) < CLOSE) {
    marks.push(
      { id: HOLES[0].id, at: ours, side: 'below' },
      { id: HOLES[1].id, at: theirs, side: 'below' },
    );
  }
  for (const member of [2, 3]) {
    if (myr < outcome.ends[member]) {
      marks.push({ id: memberMark(MEMBERS[member]), at: memberAt(outcome.id, member, myr) });
    }
  }
  return marks;
}
