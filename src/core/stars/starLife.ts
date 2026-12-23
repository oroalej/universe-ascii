/** The life of a star as a story: its size, light and mass at any age, and stages that take time to watch. */

/** Nominal effective temperature of the Sun: IAU 2015 Resolution B3. */
export const SOLAR_TEMPERATURE = 5772;
export const SECONDS_PER_YEAR = 365.25 * 86_400;

export type LifeId = 'red-dwarf' | 'sun' | 'heavy' | 'heaviest';
export type TrackRow = [age: number, light: number, radius: number, mass: number];

export interface StarState {
  /** Years. */
  age: number;
  /** Compared with the Sun today. */
  light: number;
  radius: number;
  mass: number;
  /** Kelvin. 0 for a black hole. */
  temperature: number;
}

/** What there is to see: a cloud with no star yet, a star, the ball of gas of an explosion, or what is left. */
export type StarKind = 'cloud' | 'star' | 'fireball' | 'neutron-star' | 'black-hole';

/** Gas around a star: thrown off by it, or pushed away and lit by a hot one. */
export interface GasShell {
  kind: 'planetary' | 'wreck' | 'bubble' | 'swept';
  /** km */
  radius: number;
  /** 0 to 1, for both. */
  strength: number;
  /** Whether the gas glows itself, rather than only scatters the light of the star. */
  glow: number;
}

/** What a star is born in, or what is left of its planets in the end. Lengths in km, shares from 0 to 1. */
export interface Nursery {
  /** Radius of the falling cloud, how much of it is left, and how far its middle has fallen in. */
  cloud: { radius: number; strength: number; packed: number };
  /** The disc around the star, how deep planets have cut their gaps into it, and its inner edge if the star does not set it. */
  disc: { radius: number; inner?: number; strength: number; gaps: number };
  /** The two jets along the axis of the disc, each this long. */
  jets: { length: number; strength: number };
  /** How much gas falls from the disc onto the star, along its magnetic field. */
  streams: number;
}

export interface Stage {
  id: string;
  name: string;
  /** Other words that find it. */
  also?: string;
  text: string;
  /** What its plasma does. */
  plasma: string;
  start: number;
  end: number;
  /** Real seconds that the story spends on it. */
  seconds: number;
  /**
   * Where most of it happens: early or late stages have their time stretched there. `floor` is the finest
   * step, years. Without this, time runs evenly.
   */
  dense?: { at: 'start' | 'end'; floor: number };
}

interface LifeRecord {
  id: LifeId;
  name: string;
  title: string;
  track: readonly TrackRow[];
  /** Moments after which things change ever more slowly, by a power of the time since then. */
  restarts: readonly number[];
  /** A moment with a name of its own on the time bar. The story opens there. */
  landmark?: { name: string; age: number };
  /** When the core falls in. Ages near it are told as time before and after it. */
  collapse?: number;
  /** Years since the star was born, less than 0 before that. */
  sinceBirth?: (age: number) => number;
  kindAt?: (age: number) => StarKind;
  gas?: (age: number) => GasShell | null;
  nursery?: (age: number) => Nursery | null;
  stages: readonly Omit<Stage, 'start'>[];
}

export const ramp = (value: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Even steps in the logarithm. A black hole gives no light at all, and neither does a cloud. */
const between = (from: number, to: number, share: number): number =>
  from === to || from === 0 ? from : from * (to / from) ** share;

/** Where in a rising list a value belongs. */
const indexAt = (values: readonly number[], value: number): number => {
  let low = 0;
  let high = values.length;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (values[middle] <= value) low = middle;
    else high = middle;
  }
  return low;
};

export function tellLife(record: LifeRecord) {
  const { track, restarts } = record;
  const ages = track.map(([age]) => age);
  const firstAge = ages[0];
  const lastAge = ages[ages.length - 1];

  const stages: readonly Stage[] = record.stages.map((stage, i) => ({
    ...stage,
    start: i === 0 ? firstAge : record.stages[i - 1].end,
  }));
  const ageStarts = stages.map(({ start }) => start);
  /** Real seconds from the start of the story to each stage. */
  const stageStarts: readonly number[] = stages.map((_, i) =>
    stages.slice(0, i).reduce((sum, { seconds }) => sum + seconds, 0),
  );
  /** How long the whole story takes at the usual pace. */
  const seconds = stages.reduce((sum, stage) => sum + stage.seconds, 0);

  /** Size, light and mass at an age. Outside the record it is the first or the last entry. */
  function stateAt(age: number): StarState {
    const wanted = Math.min(lastAge, Math.max(firstAge, age));
    const at = Math.min(track.length - 2, indexAt(ages, wanted));
    const [from, to] = [track[at], track[at + 1]];
    const zero = restarts.findLast((moment) => moment < from[0]);
    const share =
      zero === undefined
        ? (wanted - from[0]) / (to[0] - from[0])
        : Math.log((wanted - zero) / (from[0] - zero)) /
          Math.log((to[0] - zero) / (from[0] - zero));
    const light = between(from[1], to[1], share);
    const radius = between(from[2], to[2], share);
    return {
      age: wanted,
      light,
      radius,
      mass: between(from[3], to[3], share),
      temperature: SOLAR_TEMPERATURE * (light / radius ** 2) ** 0.25,
    };
  }

  /** The age that the story has reached after some seconds. Time slows down where a lot happens. */
  function ageAt(place: number): number {
    const at = indexAt(stageStarts, place);
    const { start, end, seconds: length, dense } = stages[at];
    const share = ramp(place, stageStarts[at], stageStarts[at] + length);
    if (!dense) return start + share * (end - start);
    const spread = (part: number) => dense.floor * ((1 + (end - start) / dense.floor) ** part - 1);
    return dense.at === 'start' ? start + spread(share) : end - spread(1 - share);
  }

  /** The other way round: where in the story an age comes. */
  function secondsAt(age: number): number {
    const at = indexAt(ageStarts, age);
    const { start, end, seconds: length, dense } = stages[at];
    const past = Math.min(end - start, Math.max(0, age - start));
    const part = (years: number) =>
      dense ? Math.log1p(years / dense.floor) / Math.log1p((end - start) / dense.floor) : 0;
    const share = !dense
      ? past / (end - start)
      : dense.at === 'start'
        ? part(past)
        : 1 - part(end - start - past);
    return stageStarts[at] + share * length;
  }

  return {
    ...record,
    firstAge,
    lastAge,
    /** Where the story opens. */
    opening: record.landmark?.age ?? firstAge,
    stages,
    stageStarts,
    seconds,
    /** The whole record, for drawing it as a line. */
    whole: ages.map(stateAt),
    stateAt,
    ageAt,
    secondsAt,
    stageAt: (age: number): Stage => stages[indexAt(ageStarts, age)],
    /** Years that go by per second of the story. */
    yearsPerSecond(place: number): number {
      const step = 0.05;
      const from = Math.min(seconds - step, Math.max(0, place - step / 2));
      return (ageAt(from + step) - ageAt(from)) / step;
    },
    kindAt: record.kindAt ?? ((): StarKind => 'star'),
    gas: record.gas ?? ((): GasShell | null => null),
    nursery: record.nursery ?? ((): Nursery | null => null),
    sinceBirth: record.sinceBirth ?? ((age: number) => age),
  };
}

export type StarLife = ReturnType<typeof tellLife>;
