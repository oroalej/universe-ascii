import { bodyById } from '@/core/bodies/index.ts';
import { AU_KM, GM_SUN, SECONDS_PER_DAY } from '@/core/constants.ts';
import { escapeSpeed, pullOf } from '@/core/plumes/ballistics.ts';
import { indexAt } from '@/core/stories/stages.ts';
import { type Machine, machines } from '@/core/trip/machines.ts';
import { paceAlong } from '@/core/trip/pace.ts';
import { ABOVE_EARTH, type Way } from '@/core/trip/way.ts';

/** The film of a trip: when the vehicle leaves, when the camera shows all of the way, and when it gets there. */

export type TripStageId = 'ready' | 'away' | 'way' | 'there';
export interface TripStage {
  id: TripStageId;
  name: string;
  /** How long it is in the film. */
  seconds: number;
}
const STAGES: readonly Omit<TripStage, 'seconds'>[] = [
  { id: 'ready', name: 'Ready' },
  { id: 'away', name: 'Leaving the Earth' },
  { id: 'way', name: 'On the way' },
  { id: 'there', name: 'Arrival' },
];

/** Seconds into the film. */
export interface Film {
  way: Way;
  /** From when to when the camera flies from the vehicle to where all of the way is in view. */
  out: { leave: number; arrive: number };
  /** And back to the vehicle. Null for goals that are only shown from afar. */
  back: { leave: number; arrive: number } | null;
  /** When the vehicle gets to the goal. */
  there: number;
  /** How long the film is. */
  seconds: number;
  /** How far the vehicle is, km. */
  kmAt: (seconds: number) => number;
  /** What the calendar shows, TDB days since J2000. */
  dateAt: (seconds: number) => number;
  stages: readonly TripStage[];
  stageStarts: readonly number[];
}

/** The vehicle leaves this long after the film begins. */
export const GO = 7;
/** Seconds of the film next to the Earth and next to the goal, and across all of the rest. */
const SLOW = { earth: 2.4, goal: 2.3, rest: 17 };
/** The camera turns to all of the way here, km or a share of a short one. */
const EARTH_GONE = { km: 90_000, share: 0.12 };
/** It is back this many closest distances before the goal. */
const BACK_BEFORE = 13;
/** How long both flights of the camera take. */
const FLIGHT = { out: 5, back: 4.6, far: 9 };
/** The film slows down over this much of itself, and then the vehicle rests at the goal. */
const BRAKE = 1.3;
const REST = 7;
/** Next to the Earth, seconds on the calendar for each second of the film, so that the Earth turns. */
const TURNING = 300;

/** What the calendar is short of the date of a straight way: the Earth still turns until the camera is off. */
const ahead = (seconds: number): number => (seconds > 2 ? seconds - 1 : seconds ** 2 / 4);

const films = new WeakMap<Way, Film>();
export function filmOf(way: Way): Film {
  let film = films.get(way);
  if (!film) films.set(way, (film = makeFilm(way)));
  return film;
}

function makeFilm(way: Way): Film {
  const { km, last, leaves, coast } = way;
  const stops = [{ at: 0, near: ABOVE_EARTH, seconds: SLOW.earth }];
  if (last !== null) stops.push({ at: km, near: last, seconds: SLOW.goal });
  const pace = paceAlong(stops, km, SLOW.rest);
  const braking = GO + pace.seconds - BRAKE;
  const there = braking + 2 * BRAKE;
  const kmAt = (seconds: number): number => {
    if (seconds <= braking) return pace.kmAt(seconds - GO);
    const share = Math.min(1, (seconds - braking) / (2 * BRAKE));
    return pace.kmAt(pace.seconds - BRAKE + BRAKE * (2 * share - share ** 2));
  };
  const leave = GO + pace.secondsAt(Math.min(EARTH_GONE.km, EARTH_GONE.share * km));
  const out = { leave, arrive: leave + (last === null ? FLIGHT.far : FLIGHT.out) };
  const next = last === null ? null : GO + pace.secondsAt(km - BACK_BEFORE * last);
  const back = next === null ? null : { leave: next - FLIGHT.back, arrive: next };
  const still = out.leave + 2;
  const starts = [0, GO - 0.5, out.leave + 0.8, back ? back.leave + 2.4 : there - 1.5];
  const seconds = there + REST;
  return {
    ...{ way, out, back, there, seconds, kmAt },
    dateAt(seconds) {
      if (coast && seconds >= GO) return leaves + way.daysAt(kmAt(seconds));
      const short = coast ? GO - seconds : ahead(Math.max(0, still - seconds));
      return leaves - (TURNING * short) / SECONDS_PER_DAY;
    },
    stages: STAGES.map((stage, i) => ({
      ...stage,
      seconds: (starts[i + 1] ?? seconds) - starts[i],
    })),
    stageStarts: starts,
  };
}

export const stageAt = ({ stages, stageStarts }: Film, seconds: number): TripStage =>
  stages[indexAt(stageStarts, seconds)];

type Speed = Pick<Machine, 'speed'>;
/** How long a machine is on its way for a distance along it, s. */
export const secondsFor = ({ speed }: Speed, { coast, daysAt }: Way, km: number): number =>
  coast ? daysAt(km) * SECONDS_PER_DAY : km / speed;

/** For all of the way, s. */
export const secondsTo = (machine: Speed, way: Way): number =>
  way.coast ? (way.coast.arrives - way.coast.leaves) * SECONDS_PER_DAY : way.km / machine.speed;

/** The fastest first. */
export const inOrder: readonly Machine[] = [...machines].sort((a, b) => b.speed - a.speed);

/** Escape speeds, km/s: from the ground of the Earth, and from the Sun at the distance of the Earth. */
export const ESCAPE = {
  earth: escapeSpeed(pullOf(bodyById('earth')!)),
  sun: escapeSpeed({ gm: GM_SUN, radius: AU_KM }),
} as const;
