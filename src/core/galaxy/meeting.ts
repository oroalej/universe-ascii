import { DISCS } from '@/core/galaxy/meetingDiscs.ts';
import record from '@/core/galaxy/meeting.json';
import { KMS } from '@/core/physics/galacticOrbit.ts';
import { distance, scale, sub, type Vec3 } from '@/core/math/vec3.ts';

/**
 * How the Milky Way and the Andromeda Galaxy may meet: one future in which they become one galaxy, and one in
 * which they miss each other. Both are worked out in `tools/meeting`, from measured places and speeds.
 *
 * Places are in kpc on galactic axes around the centre of mass of the two, and times in millions of years
 * from today.
 */

export type OutcomeId = 'merge' | 'miss';
export const MEMBERS = ['milky-way', 'andromeda', 'triangulum', 'lmc'] as const;
export type MemberId = (typeof MEMBERS)[number];

/** From the centre of the Milky Way to the point that everything here moves around, today, kpc. */
export const MEETING_ORIGIN: Readonly<Vec3> = [
  record.origin[0],
  record.origin[1],
  record.origin[2],
];

export interface MeetingStage {
  id: string;
  name: string;
  text: string;
  start: number;
  end: number;
  /** Real seconds that the story spends on it. */
  seconds: number;
}

export interface Outcome {
  id: OutcomeId;
  name: string;
  stages: readonly MeetingStage[];
  /** Real seconds from the start of the story to each stage. */
  stageStarts: readonly number[];
  seconds: number;
  end: number;
  /** When the two are closest for the first time, and how close the middles come, kpc. */
  closest: { myr: number; apart: number };
  /** When each of `MEMBERS` has become part of another one. */
  ends: readonly number[];
}

const { step: STEP } = record;

/** Where a galaxy is. Smooth between the rows of the table. */
export function memberAt(outcome: OutcomeId, member: number, myr: number): Vec3 {
  const { rows } = record[outcome];
  const at = Math.min(rows.length - 1, Math.max(0, myr / STEP));
  const i = Math.min(rows.length - 2, Math.floor(at));
  const t = at - i;
  const [b, c] = [rows[i], rows[i + 1]];
  // At either end it goes on as it went.
  const [a, d] = [rows[i - 1], rows[i + 2]];
  return [0, 1, 2].map((axis) => {
    const k = member * 3 + axis;
    const [from, to] = [b[k], c[k]];
    const before = a ? a[k] : 2 * from - to;
    const after = d ? d[k] : 2 * to - from;
    const bend = 2 * before - 5 * from + 4 * to - after + t * (3 * (from - to) + after - before);
    return from + (t / 2) * (to - before + t * bend);
  }) as Vec3;
}

/** Between the middles of the two large galaxies, kpc. */
export const apartAt = (outcome: OutcomeId, myr: number): number =>
  distance(memberAt(outcome, 0, myr), memberAt(outcome, 1, myr));

/** How fast they get closer, km/s. Negative while they move apart. */
export const closingSpeedAt = (outcome: OutcomeId, myr: number): number => {
  const from = Math.max(0, myr - 5);
  return (apartAt(outcome, from) - apartAt(outcome, from + 10)) / 10 / KMS;
};

/** The first time that they stop getting closer. */
function firstPass(outcome: OutcomeId): Outcome['closest'] {
  let best = { myr: 0, apart: Infinity };
  for (let myr = 0; myr <= 10_000; myr += 5) {
    const apart = apartAt(outcome, myr);
    if (apart > best.apart + 1) break;
    if (apart < best.apart) best = { myr, apart };
  }
  return best;
}

type StageText = Omit<MeetingStage, 'start'>;

function tell(id: OutcomeId, name: string, texts: readonly StageText[]): Outcome {
  const stages = texts.map((stage, i) => ({ ...stage, start: i === 0 ? 0 : texts[i - 1].end }));
  return {
    ...{ id, name, stages },
    stageStarts: stages.map((_, i) =>
      stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
    ),
    seconds: stages.reduce((sum, { seconds }) => sum + seconds, 0),
    end: stages[stages.length - 1].end,
    closest: firstPass(id),
    ends: record[id].ends.map((end) => end ?? Infinity),
  };
}

export const outcomes: Readonly<Record<OutcomeId, Outcome>> = {
  merge: tell('merge', 'They merge', [
    {
      ...{ id: 'approach', name: 'Falling together', end: 4500, seconds: 22 },
      text: 'Gravity pulls the two galaxies together, faster and faster. On the way the Milky Way swallows the Large Magellanic Cloud.',
    },
    {
      ...{ id: 'first', name: 'First pass', end: 4850, seconds: 20 },
      text: 'They go right through each other. Stars are so far apart that hardly any two will hit. Gas is different: where the clouds of both galaxies run into each other, they are stopped and squeezed. And each galaxy pulls harder on the near side of the other one than on its far side, which bends both discs out of shape.',
    },
    {
      ...{ id: 'bridge', name: 'Bridge and tails', end: 5050, seconds: 15 },
      text: 'The near side of each disc is drawn out into a bridge between the galaxies. The far side is left behind and swings out as a long tail. Both are made of stars and gas that still move much as they did in their disc.',
    },
    {
      ...{ id: 'apart', name: 'Thrown apart', end: 5350, seconds: 15 },
      text: 'The pass has cost the galaxies so much speed that they cannot get away. Dark matter took it up: it is stirred like water behind a boat. They slow down, stop and turn around.',
    },
    {
      ...{ id: 'second', name: 'Second pass', end: 5650, seconds: 16 },
      text: 'They fall back, more slowly than the first time and almost straight at each other. This pass goes deeper, and what was left of the discs is torn open.',
    },
    {
      ...{ id: 'middles', name: 'Middles merge', end: 6000, seconds: 18 },
      text: 'Each swing is shorter than the last, until the two bright middles are one. Gas loses its swing in the crashes and falls to the middle. The two giant black holes sink there as well.',
    },
    {
      ...{ id: 'shells', name: 'Shells', end: 6800, seconds: 18 },
      text: 'Stars that were thrown out fall back, shoot through the middle and climb out on the other side. Where they turn around they crowd together, and that draws shells around the new galaxy.',
    },
    {
      ...{ id: 'one', name: 'One galaxy', end: 8000, seconds: 14 },
      text: 'Shells and streams spread out and fade. What is left is a large round galaxy without arms, in which stars circle in all directions.',
    },
  ]),
  miss: tell('miss', 'They miss', [
    {
      ...{ id: 'approach', name: 'Falling together', end: 5400, seconds: 22 },
      text: 'It starts the same way. But here Andromeda moves faster to the side, still within what had been measured by 2025. On the way it swallows the Triangulum Galaxy.',
    },
    {
      ...{ id: 'closest', name: 'Closest', end: 7700, seconds: 16 },
      text: 'They pass each other at a distance. The middle of each stays outside the dark halo of the other one, so little slows them down, and both keep their discs.',
    },
    {
      ...{ id: 'away', name: 'Moving apart', end: 10_000, seconds: 14 },
      text: 'They move apart again, more and more slowly. Gravity may bring them back one day, but this model does not look further ahead.',
    },
  ]),
};
export const outcomeById = (id: string | null): Outcome =>
  id === 'miss' ? outcomes.miss : outcomes.merge;

const stageIndex = (starts: readonly number[], value: number): number =>
  Math.max(
    0,
    starts.findLastIndex((start) => start <= value),
  );

const paceOf = ({ start, end, seconds }: MeetingStage): number => (end - start) / seconds;
/** Millions of years per second at the start of a stage, in between those of the two around it. */
function paceAtStart(stages: readonly MeetingStage[], i: number): number {
  const [before, after] = [stages[i - 1] ?? stages[0], stages[i] ?? stages[stages.length - 1]].map(
    paceOf,
  );
  return (2 * before * after) / (before + after);
}
/** Which stage a second belongs to, and how far into it that is, 0 to 1. */
function placeInStory({ stages, stageStarts }: Outcome, seconds: number) {
  const i = stageIndex(stageStarts, seconds);
  const share = Math.min(1, Math.max(0, (seconds - stageStarts[i]) / stages[i].seconds));
  return { i, share };
}

/** The time that the story has reached after some seconds. Its pace changes smoothly from stage to stage. */
export function myrAt(outcome: Outcome, seconds: number): number {
  const { i, share: t } = placeInStory(outcome, seconds);
  const { stages } = outcome;
  const { start, end, seconds: length } = stages[i];
  const [from, to] = [paceAtStart(stages, i) * length, paceAtStart(stages, i + 1) * length];
  const left = 1 - t;
  return (
    start * (1 + 2 * t) * left * left +
    end * t * t * (3 - 2 * t) +
    from * t * left * left -
    to * t * t * left
  );
}
/** Millions of years that go by in a second there. */
export function paceAt(outcome: Outcome, seconds: number): number {
  const half = 0.01;
  const from = Math.max(0, Math.min(outcome.seconds - 2 * half, seconds - half));
  return (myrAt(outcome, from + 2 * half) - myrAt(outcome, from)) / (2 * half);
}
/** The second at which the story reaches a time. */
export function secondsAt(outcome: Outcome, myr: number): number {
  let [from, to] = [0, outcome.seconds];
  if (myr >= outcome.end) return to;
  // The story never goes back, so halving finds the place.
  for (let i = 0; i < 50; i++) {
    const middle = (from + to) / 2;
    if (myrAt(outcome, middle) < myr) from = middle;
    else to = middle;
  }
  return to;
}
export const stageAt = ({ stages }: Outcome, myr: number): MeetingStage =>
  stages[
    stageIndex(
      stages.map(({ start }) => start),
      myr,
    )
  ];

/** The two middles count as one below this distance, kpc, once they no longer swing far apart. */
const TOGETHER = 8;
const LAST_SWINGS = 5800;
export const isOne = ({ id }: Outcome, myr: number): boolean =>
  id === 'merge' && myr > LAST_SWINGS && apartAt(id, myr) < TOGETHER;

/** Stars like the Sun in the simulation, and how far from the middle they end up, kpc. */
export const sunLikeStars = record.suns;

/**
 * The stars and the gas of both galaxies in a simulation, at the times in `times`. Before the first of them
 * the discs only turn.
 */
export const starFrames: {
  times: readonly number[];
  parts: Readonly<Record<StarPart, number>>;
  placeUnit: number;
  speedUnit: number;
} = record.stars;
/** Those in the `Far` parts are thrown far out. More of them are shown, so that tails and shells stand out. */
export type StarPart =
  'suns' | 'mwDisc' | 'mwBulge' | 'mwFar' | 'm31Disc' | 'm31Bulge' | 'm31Far' | 'mwGas' | 'm31Gas';
export const STAR_COUNT = Object.values(starFrames.parts).reduce((sum, count) => sum + count, 0);
/** Those of the Milky Way come first. */
export const MILKY_WAY_STARS =
  starFrames.parts.suns +
  starFrames.parts.mwDisc +
  starFrames.parts.mwBulge +
  starFrames.parts.mwFar;
/** The gas comes last: first that of the Milky Way, then that of Andromeda. */
export const GAS_COUNT = starFrames.parts.mwGas + starFrames.parts.m31Gas;
export const FIRST_GAS = STAR_COUNT - GAS_COUNT;

/** For each frame, four whole numbers per star: a place or a speed, and a zero to keep them aligned. */
export interface StarTracks {
  places: Int16Array<ArrayBuffer>;
  speeds: Int8Array<ArrayBuffer>;
  /** When each piece of gas becomes a star, millions of years from today, or 0 if it stays gas. */
  births: Uint16Array<ArrayBuffer>;
}

/** 0, 1, 2, 3, 4 ... as 0, -1, 1, -2, 2: small numbers of either sign are packed as small ones without. */
const unfold = (value: number): number => (value >> 1) ^ -(value & 1);

/**
 * Unpacks what `tools/meeting/build_meeting.py` wrote. Each frame is stored as the difference from where the
 * last one leads, first the low bytes of the places, then the high ones, then the speeds. The births come last.
 */
export function* unpackStars(bytes: Uint8Array): Generator<void, StarTracks, void> {
  const { times, placeUnit, speedUnit } = starFrames;
  const frame = STAR_COUNT * 3;
  const all = frame * times.length;
  const places = new Int16Array(STAR_COUNT * 4 * times.length);
  const speeds = new Int8Array(STAR_COUNT * 4 * times.length);
  for (let f = 0; f < times.length; f++) {
    const reach = f === 0 ? 0 : ((times[f] - times[f - 1]) * KMS * speedUnit) / 2 / placeUnit;
    for (let axis = 0; axis < 3; axis++) {
      let from = f * frame + axis * STAR_COUNT;
      let to = f * STAR_COUNT * 4 + axis;
      for (let i = 0; i < STAR_COUNT; i++, from++, to += 4) {
        const change = unfold(bytes[from] | (bytes[all + from] << 8));
        const faster = unfold(bytes[2 * all + from]);
        const before = to - STAR_COUNT * 4;
        const speed = f === 0 ? faster : speeds[before] + faster;
        speeds[to] = speed;
        places[to] =
          f === 0
            ? change
            : places[before] + Math.floor((speeds[before] + speed) * reach + 0.5) + change;
      }
    }
    yield;
  }
  const births = Uint16Array.from(
    { length: GAS_COUNT },
    (_, i) => bytes[3 * all + 2 * i] | (bytes[3 * all + 2 * i + 1] << 8),
  );
  return { places, speeds, births };
}

/** The two frames around a time, how far it is from the first to the second, and the time between them. */
export function framesAt(myr: number): { from: number; to: number; share: number; span: number } {
  const { times } = starFrames;
  const from = Math.min(times.length - 2, stageIndex(times, myr));
  const span = times[from + 1] - times[from];
  return { from, to: from + 1, share: Math.min(1, Math.max(0, (myr - times[from]) / span)), span };
}

/** km/s in a table of speeds, times million years, in the units of a table of places. */
export const SPEED_REACH = (KMS * starFrames.speedUnit) / starFrames.placeUnit;

/** Place of one star, kpc. Only from the first frame on. */
export function starAt({ places, speeds }: StarTracks, star: number, myr: number): Vec3 {
  const { from, to, share: t, span } = framesAt(myr);
  const [a, b] = [(from * STAR_COUNT + star) * 4, (to * STAR_COUNT + star) * 4];
  const reach = span * SPEED_REACH;
  const place = [0, 1, 2].map(
    (axis) =>
      places[a + axis] * (1 + 2 * t) * (1 - t) ** 2 +
      places[b + axis] * t * t * (3 - 2 * t) +
      reach * (speeds[a + axis] * t * (1 - t) ** 2 - speeds[b + axis] * t * t * (1 - t)),
  ) as Vec3;
  return scale(place, place, starFrames.placeUnit);
}

/** Discs keep the shape of their arms while the stars pass through, so before they meet all turns at one rate. */
export const armAngle = (member: number, myr: number): number =>
  DISCS[member].turning * KMS * (myr - starFrames.times[0]);

const { rates, left } = record.births;
/** A value from a table with one row for every step from the first frame on. */
const onTable = (table: readonly number[], myr: number): number => {
  const at = Math.min(table.length - 1, Math.max(0, (myr - starFrames.times[0]) / STEP));
  const i = Math.min(table.length - 2, Math.floor(at));
  return table[i] + (at - i) * (table[i + 1] - table[i]);
};
/** Mass of the stars that both galaxies of the simulation make in a year, Suns. */
export const birthRateAt = (myr: number): number => onTable(rates, myr);
/** When most stars are born, millions of years from today. */
export const peakOfBirths = starFrames.times[0] + STEP * rates.indexOf(Math.max(...rates));
/** Share of the gas at the start of the simulation that is still gas. */
export const gasLeftAt = (myr: number): number => onTable(left, myr);

/** From the Milky Way to Andromeda today. */
export const wayToAndromeda: Readonly<Vec3> = sub(
  [0, 0, 0],
  memberAt('merge', 1, 0),
  memberAt('merge', 0, 0),
);
