import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { type Course, type StageText, tellCourse } from '@/core/stories/course.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** The known objects that came to the Sun from other stars, in the order in which they were found. */
export const VISITORS = ['oumuamua', 'borisov', 'atlas-3i'] as const;
export type VisitorId = (typeof VISITORS)[number];
export const isVisitor = (id: string): id is VisitorId => VISITORS.some((known) => known === id);

/** The parts of their story: all of them, or one at a time. */
export type VisitId = 'together' | VisitorId;

/** A second of a stage, and the date on the clock at that second, UTC. */
export type DateMark = readonly [second: number, date: string];

/** A line of sight between two bodies, for some seconds of a stage. */
export interface SightLine {
  /** Who looks, or what is close: the id of a body, and what to call it there. */
  body: string;
  /** Without it, the visitor that the story follows. */
  visitor?: VisitorId;
  /** What the line stands for. Its length comes after it. */
  text: string;
  /** Whether light goes along it to somebody who looks. Otherwise it only shows a distance. */
  seen: boolean;
  /** Seconds since the start of the stage. */
  from: number;
  to: number;
}

export interface VisitStage extends StageText {
  sights?: readonly SightLine[];
  /** The clock runs smoothly from one to the next. The first is at 0, and the last stage also has one for its end. */
  dates: readonly DateMark[];
}

/** Something that happened to a visitor, with a place on its path. */
export interface PathEvent {
  id: string;
  /** UTC. Without an hour it is known to the day. */
  date: string;
  /** For the mark on the path, in a few words. */
  mark: string;
  /** For the list on the card. */
  title: string;
  text: string;
}

export interface Visit extends Course<VisitStage> {
  id: VisitId;
  title: string;
}

export const dateOf = (date: string): number =>
  utcMsToTdb(Date.parse(date.length > 10 ? `${date}Z` : `${date}T00:00Z`));

/** Stages one after the other. The number that moves on is the date, in TDB days since J2000. */
export function tellVisit(id: VisitId, title: string, stages: readonly VisitStage[]): Visit {
  const marks: [second: number, tdb: number][] = [];
  let from = 0;
  for (const { dates, seconds } of stages) {
    for (const [second, date] of dates) marks.push([from + second, dateOf(date)]);
    from += seconds;
  }
  return { id, title, ...tellCourse(stages, wayThrough(marks)) };
}

/** Simulated seconds per second of the story. */
export const clockRateAt = (visit: Visit, seconds: number): number =>
  visit.perSecond(seconds) * SECONDS_PER_DAY;
