/** Stories that run for some real seconds, while the time in them takes steps of very different lengths. */

export interface PacedStage {
  id: string;
  name: string;
  /** Other words that find it. */
  also?: string;
  text: string;
  /** In the unit of time of the story, such as years. */
  start: number;
  end: number;
  /** Real seconds that the story spends on it. */
  seconds: number;
  /**
   * Where most of it happens: early or late stages have their time stretched there. `floor` is the finest
   * step, in the unit of time of the story. Without this, time runs evenly.
   */
  dense?: { at: 'start' | 'end'; floor: number };
}

export const ramp = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Where in a rising list a value belongs. */
export const indexAt = (values: readonly number[], value: number): number => {
  let low = 0;
  let high = values.length;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (values[middle] <= value) low = middle;
    else high = middle;
  }
  return low;
};

export type StagedStory<S extends PacedStage> = ReturnType<typeof tellStages<S>>;

/** Stages one after the other, from a first moment on, and the way from real seconds to moments and back. */
export function tellStages<S extends PacedStage>(
  parts: readonly Omit<S, 'start'>[],
  firstMoment: number,
) {
  const stages = parts.map((stage, i) => ({
    ...stage,
    start: i === 0 ? firstMoment : parts[i - 1].end,
  })) as unknown as readonly S[];
  const starts = stages.map(({ start }) => start);
  /** Real seconds from the start of the story to each stage. */
  const stageStarts: readonly number[] = stages.map((_, i) =>
    stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
  );
  /** How long the whole story takes at the usual pace. */
  const seconds = stages.reduce((sum, stage) => sum + stage.seconds, 0);

  /** The moment that the story has reached after some seconds. Time slows down where a lot happens. */
  function momentAt(place: number): number {
    const at = indexAt(stageStarts, place);
    const { start, end, seconds: length, dense } = stages[at];
    const share = ramp(place, stageStarts[at], stageStarts[at] + length);
    if (!dense) return start + share * (end - start);
    const spread = (part: number) => dense.floor * ((1 + (end - start) / dense.floor) ** part - 1);
    return dense.at === 'start' ? start + spread(share) : end - spread(1 - share);
  }

  /** The other way round: where in the story a moment comes. */
  function secondsAt(moment: number): number {
    const at = indexAt(starts, moment);
    const { start, end, seconds: length, dense } = stages[at];
    const past = Math.min(end - start, Math.max(0, moment - start));
    const part = (time: number) =>
      dense ? Math.log1p(time / dense.floor) / Math.log1p((end - start) / dense.floor) : 0;
    const share = !dense
      ? past / (end - start)
      : dense.at === 'start'
        ? part(past)
        : 1 - part(end - start - past);
    return stageStarts[at] + share * length;
  }

  return {
    stages,
    stageStarts,
    seconds,
    momentAt,
    secondsAt,
    stageAt: (moment: number): S => stages[indexAt(starts, moment)],
    /** How much time goes by per second of the story. */
    perSecond(place: number): number {
      const step = 0.05;
      const from = Math.min(seconds - step, Math.max(0, place - step / 2));
      return (momentAt(from + step) - momentAt(from)) / step;
    },
  };
}
