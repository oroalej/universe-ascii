/** Stories that run along one number, such as a time or a distance, which moves smoothly but not evenly. */

export interface StageText {
  id: string;
  name: string;
  /** Other words that find it. */
  also?: string;
  text: string;
  /** Real seconds that the story spends on it. */
  seconds: number;
}
export type CourseStage<S extends StageText> = S & {
  /** The number at either end. */
  start: number;
  end: number;
};

export interface Course<S extends StageText = StageText> {
  stages: readonly CourseStage<S>[];
  /** Real seconds from the start of the story to each stage. */
  stageStarts: readonly number[];
  /** How long the whole story takes at the usual pace. */
  seconds: number;
  /** Where the number is after some seconds. */
  valueAt: (seconds: number) => number;
  /** The other way round. Where it stands still, the earliest second. */
  secondsAt: (value: number) => number;
  stageAt: (seconds: number) => CourseStage<S>;
  /** How much the number changes per second of the story. */
  perSecond: (seconds: number) => number;
}

const STEP = 0.05;

/** @param valueAt the number after some seconds, which never goes back */
export function tellCourse<S extends StageText>(
  texts: readonly S[],
  valueAt: (seconds: number) => number,
): Course<S> {
  const stageStarts = texts.map((_, i) =>
    texts.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
  );
  const seconds = texts.reduce((sum, text) => sum + text.seconds, 0);
  const stages = texts.map((text, i) => ({
    ...text,
    start: valueAt(stageStarts[i]),
    end: valueAt(stageStarts[i] + text.seconds),
  }));
  return {
    ...{ stages, stageStarts, seconds, valueAt },
    secondsAt(value) {
      let [low, high] = [0, seconds];
      if (value <= valueAt(low)) return low;
      if (value > valueAt(high)) return high;
      for (let i = 0; i < 60; i++) {
        const middle = (low + high) / 2;
        if (valueAt(middle) < value) low = middle;
        else high = middle;
      }
      return high;
    },
    stageAt(place) {
      const next = stageStarts.findIndex((start) => start > place);
      return stages[next === -1 ? stages.length - 1 : Math.max(0, next - 1)];
    },
    perSecond(place) {
      const from = Math.min(seconds - STEP, Math.max(0, place - STEP / 2));
      return (valueAt(from + STEP) - valueAt(from)) / STEP;
    },
  };
}
