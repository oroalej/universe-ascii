import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { type Machine, machineById, type MachineId, machines } from '@/core/trip/machines.ts';
import { paceAlong } from '@/core/trip/pace.ts';
import type { PassedId, RoadStopId } from '@/core/trip/road.ts';
import { smoothWay, wayThrough } from '@/core/stories/smoothWay.ts';
import { indexAt, ramp } from '@/core/stories/stages.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/** The film of the trip: which part comes when, how far the machine has got, and what the calendar shows. */

/** The trip starts then: the Moon is on the side of the road, and its near side is in full light. */
export const TRIP_TDB = calendarToTdb(2026, 5, 31, 21);

/** Along the road, km: see `buildRoad`, which has to agree. */
export const ROAD_KM: Record<RoadStopId, number> = {
  earth: 0,
  moon: 407_067,
  mars: 70_679_747,
  jupiter: 642_983_645,
  saturn: 1_346_586_328,
  uranus: 2_699_851_669,
  neptune: 4_383_128_974,
  edge: 17_634_846_600,
};
/** Closest distances, km, and seconds of the film at each stop. */
const PASSES: readonly (readonly [RoadStopId, near: number, seconds: number])[] = [
  ['earth', 8600, 2.6],
  ['moon', 5248, 1.8],
  ['mars', 9882, 1.8],
  ['jupiter', 211_156, 1.9],
  ['saturn', 283_967, 2.1],
  ['uranus', 89_092, 1.8],
  ['neptune', 74_234, 1.9],
];
/** The way to the Moon takes longer, so that the Earth can be seen to shrink. */
const LEAP_SECONDS = { first: 6.2, then: 3.4 };

export const pace = paceAlong(
  PASSES.map(([id, near, seconds]) => ({ at: ROAD_KM[id], near, seconds })),
  ROAD_KM.edge,
  LEAP_SECONDS,
);

/** Seconds into the film. */
export const BEATS = {
  /** The camera leaves the record for the way that the machine really went, and gets there. */
  reach: { leave: 10.5, arrive: 16.5 },
  /** Then out to all planets, which glide into line. */
  line: { leave: 27.5, arrive: 33.5, from: 32, to: 39.5 },
  /** In to the Earth and the Moon, where one Earth after another is put in between. */
  pair: { leave: 39.5, arrive: 45.5, from: 45, to: 49 },
  /** Down to the machine. */
  start: { leave: 51.5, arrive: 58 },
  go: 60,
  /** The camera begins to turn to each body this long before it is closest, and looks ahead again after it. */
  look: { before: 3, after: 8.2 },
} as const;

/** How much of the way that a machine really went is behind it, 0 to 1. */
export const flown = (seconds: number): number =>
  smootherstep(ramp(seconds, BEATS.reach.arrive - 0.5, BEATS.reach.arrive + 4));

/** When the trip is next to a body. */
export const passing = (id: PassedId): number => BEATS.go + pace.secondsAt(ROAD_KM[id]);

/** From there on the trip only coasts to the end of the road, while the camera backs out. */
export const COAST = { from: passing('neptune') + 4.2, seconds: 8.4 };
const EDGE_SECONDS = 12;
/** The next part of the story starts this long after each body. */
export const PAST = 2.6;
/** Where the Earth has become small enough to look ahead, km along the road. */
export const EARTH_GONE = 90_000;

export const FAR = ['star', 'galaxy', 'all'] as const;
/** What the camera backs out to in the end. */
export type FarId = (typeof FAR)[number];
export type TripStageId =
  'record' | 'reach' | 'line' | 'pair' | 'start' | PassedId | 'edge' | FarId;

export interface TripStage {
  id: TripStageId;
  name: string;
  also: string;
  seconds: number;
}

const ENDS: readonly (readonly [TripStageId, name: string, also: string, end: number])[] = [
  ['record', 'The record', 'top speed', 14],
  ['reach', 'How far it got', 'distance reach', 28.5],
  ['line', 'All in line', 'planets in line alignment', 40.5],
  ['pair', 'Earth and Moon', 'true size how many earths fit between', BEATS.start.leave + 1],
  ['start', 'Leaving the Earth', 'start take-off', BEATS.go + pace.secondsAt(EARTH_GONE)],
  ['moon', 'Moon', 'how long to the moon', passing('moon') + PAST],
  ['mars', 'Mars', 'how long to mars', passing('mars') + PAST],
  ['jupiter', 'Jupiter', 'how long to jupiter', passing('jupiter') + PAST],
  ['saturn', 'Saturn', 'how long to saturn', passing('saturn') + PAST],
  ['uranus', 'Uranus', 'how long to uranus', passing('uranus') + PAST],
  ['neptune', 'Neptune', 'how long to neptune', COAST.from],
  ['edge', 'The edge', 'heliopause interstellar solar system', COAST.from + EDGE_SECONDS],
  ['star', 'Next star', 'proxima centauri light-years', COAST.from + EDGE_SECONDS + 12],
  ['galaxy', 'Milky Way', 'across our galaxy', COAST.from + EDGE_SECONDS + 24],
  ['all', 'All we can see', 'observable universe', COAST.from + EDGE_SECONDS + 37],
];

export const stages: readonly TripStage[] = ENDS.map(([id, name, also, end], i) => ({
  ...{ id, name, also },
  seconds: end - (ENDS[i - 1]?.[3] ?? 0),
}));
export const stageStarts: readonly number[] = ENDS.map((_, i) => ENDS[i - 1]?.[3] ?? 0);
export const TRIP_SECONDS = ENDS[ENDS.length - 1][3];

export const stageAt = (seconds: number): TripStage => stages[indexAt(stageStarts, seconds)];
export const startOf = (id: TripStageId): number =>
  stageStarts[stages.findIndex((stage) => stage.id === id)];

/** How far a machine has got along the road, km. */
export const kmAt = (() => {
  const from = pace.kmAt(COAST.from - BEATS.go);
  const speed = pace.speedAt(from);
  const left = ROAD_KM.edge - from;
  // As fast as before at first, and slower and slower towards the edge.
  const steepness = (speed * COAST.seconds) / left;
  return (seconds: number): number => {
    if (seconds <= COAST.from) return pace.kmAt(seconds - BEATS.go);
    const rest = 1 - ramp(seconds, COAST.from, COAST.from + COAST.seconds);
    return ROAD_KM.edge - left * rest ** Math.max(2, steepness);
  };
})();

/** For how long a machine has been on its way, s. */
export const tripSecondsAt = ({ speed }: Pick<Machine, 'speed'>, seconds: number): number =>
  kmAt(seconds) / speed;

/** How long the camera takes from one of the last pictures to the next, seconds. */
export const BACK_OUT = { edge: 8, star: 6.5, galaxy: 6.5, all: 8 } as const;

export const smootherstep = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** 0 to 1, for how far the planets have gone into line. */
export const lineShare = (seconds: number): number =>
  smootherstep(ramp(seconds, BEATS.line.from, BEATS.line.to));

/** Seconds on the calendar in each second of the trip, in which the Earth and the planets turn. */
const TRIP_RATE = 300;
/** The calendar changes to that of the trip here, while the planets are too far to tell. */
const NEW_DATE = BEATS.line.arrive + 0.2;

/** How the calendar runs in the first two parts: seconds of the film, and days since they began. */
type Calendar = (seconds: number) => number;
const steady =
  (rate: number): Calendar =>
  (seconds) =>
    (rate * seconds) / SECONDS_PER_DAY;
/** At one rate next to the machine, and at another once the camera is far enough. */
const quicker = (first: number, then: number): Calendar => {
  const { leave, arrive } = BEATS.reach;
  const { line } = BEATS;
  const step = 0.25;
  const places: number[] = [];
  const days: number[] = [];
  let sum = 0;
  for (let seconds = 0; seconds <= NEW_DATE + step; seconds += step) {
    places.push(seconds);
    days.push(sum);
    const share = smootherstep(ramp(seconds + step / 2, leave, arrive));
    // It comes to rest before the planets leave for their places in line.
    const rest = 1 - smootherstep(ramp(seconds + step / 2, line.leave - 1, line.from));
    // In even steps for the eye, between rates that are far apart.
    sum += (first * (then / first) ** share * rest * step) / SECONDS_PER_DAY;
  }
  return smoothWay(places, days);
};
const CALENDARS: Partial<Record<MachineId, Calendar>> = {
  parker: quicker(600, 9.5 * SECONDS_PER_DAY),
  voyager: steady(300),
  apollo: quicker(20, 1200),
  station: quicker(30, 700),
};
const SITE_CALENDAR = steady(40);

/** From its launch to today, for the way that New Horizons went. */
const LONG_WAY = { from: BEATS.reach.arrive - 1.5, to: BEATS.line.leave - 1.2 };
function newHorizonsDate(start: number, today: number, seconds: number): number {
  const before = start + (300 * Math.min(seconds, LONG_WAY.from)) / SECONDS_PER_DAY;
  const share = ramp(seconds, LONG_WAY.from, LONG_WAY.to);
  if (share === 0) return before;
  // Slowly at first, so that Jupiter can be seen to go by.
  return before + (today - before) * (0.35 * share ** 2 + 0.65 * smootherstep(share) ** 1.4);
}

/** When the story of a machine opens. */
export const openingDate = ({ tdb }: Machine, today: number): number => tdb ?? today;

/** What the calendar shows, TDB days since J2000. */
export function dateAt(machine: Machine, seconds: number, today: number): number {
  if (seconds >= NEW_DATE) {
    return TRIP_TDB + ((seconds - BEATS.go) * TRIP_RATE) / SECONDS_PER_DAY;
  }
  const start = openingDate(machine, today);
  if (machine.id === 'new-horizons') return newHorizonsDate(start, today, seconds);
  return start + (CALENDARS[machine.id] ?? SITE_CALENDAR)(seconds);
}

/** When the trip is next to a body, on that calendar. */
export const dateAtStop = (id: RoadStopId): number =>
  TRIP_TDB + ((id === 'earth' ? 0 : pace.secondsAt(ROAD_KM[id])) * TRIP_RATE) / SECONDS_PER_DAY;

/** The date whose planets the line-up starts from. */
export const lastDate = (machine: Machine, today: number): number =>
  dateAt(machine, BEATS.line.from, today);

/** How long a machine would need for a distance at its top speed, s. */
export const secondsFor = ({ speed }: Pick<Machine, 'speed'>, km: number): number => km / speed;

/** The fastest first. */
export const inOrder: readonly Machine[] = [...machines].sort((a, b) => b.speed - a.speed);

/** Where the camera looks on its way, degrees to the left of the road: back to the Earth, ahead, and to each body. */
export const lookAngle = (() => {
  const { before, after } = BEATS.look;
  const ahead = 21;
  const at = (km: number): number => BEATS.go + pace.secondsAt(km);
  const points: [number, number][] = [
    [BEATS.start.arrive - 2, 104],
    [BEATS.go - 1, 112],
    [at(20), 120],
    [at(4000), 131],
    [at(26_000), 146],
    [at(EARTH_GONE), 153],
    [at(200_000), 143],
  ];
  for (const id of ['moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const) {
    const pass = passing(id);
    points.push([pass - before, ahead + (id === 'moon' ? 22 : 3)], [pass + 0.2, 80]);
    // It is followed until it is small, and then the camera looks ahead again.
    points.push([pass + 1.4, 112], [pass + 2.5, 137], [pass + 3.2, 146], [pass + after, ahead]);
  }
  return wayThrough(points);
})();

/** Escape speeds, km/s: from the ground of the Earth, and from the Sun at the distance of the Earth. */
export const ESCAPE = { earth: 11.2, sun: 42.1 } as const;

export const tripMachine = (id: MachineId): Machine => machineById(id)!;

/** When the camera is where the last pictures rest, and when the machine is at their far end, seconds. */
export const farBeats = (
  id: FarId,
): { leave: number; arrive: number; from: number; to: number } => {
  const leave = startOf(id);
  const arrive = leave + BACK_OUT[id];
  return { leave, arrive, from: arrive - 1.2, to: arrive + 2.6 };
};

/** How much of a far way the machine has done. */
export const farShare = (id: FarId, seconds: number): number => {
  const { from, to } = farBeats(id);
  return smootherstep(ramp(seconds, from, to));
};
