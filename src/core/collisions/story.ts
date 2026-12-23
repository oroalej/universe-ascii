import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';
import { wayThrough } from '@/core/stories/smoothWay.ts';

/** Two collisions that people watched: a comet with Jupiter, and a spacecraft with an asteroid. */
export type CollisionId = 'comet' | 'dart';

/** Lengths of time in days. */
export const MINUTE = 60 / SECONDS_PER_DAY;
export const HOUR = 60 * MINUTE;
export const SECOND = 1 / SECONDS_PER_DAY;

export interface CollisionStageText extends StageText {
  /** What the clock shows: seconds into the stage, and days from the event that the story counts from. */
  clock: readonly (readonly [seconds: number, moment: number])[];
}

export type CollisionStory = ReturnType<typeof tellCollision>;
export type CollisionStage = CollisionStory['stages'][number];

/** @param event the moment that a story counts from, TDB days since J2000 */
export function tellCollision<Id extends CollisionId>(
  { id, title, event }: { id: Id; title: string; event: number },
  texts: readonly CollisionStageText[],
) {
  let start = 0;
  const points = texts.flatMap(({ clock, seconds }) => {
    const from = start;
    start += seconds;
    return clock.map(([at, moment]) => [from + at, moment] as const);
  });
  const course = tellCourse(texts, wayThrough(points));
  return {
    ...course,
    ...{ id, title, event },
    /** The date at a second of the story. */
    dateAt: (seconds: number): number => event + course.valueAt(seconds),
    /** Second at which a stage starts. */
    startOf(stage: string): number {
      const index = texts.findIndex((text) => text.id === stage);
      if (index < 0) throw new Error(`No stage ${stage}`);
      return course.stageStarts[index];
    },
  };
}
