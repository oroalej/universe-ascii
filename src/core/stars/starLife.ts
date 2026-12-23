/** The life of a star as a story: its size, light and mass at any age, and stages that take time to watch. */

import { indexAt, type PacedStage, ramp, tellStages } from '@/core/stories/stages.ts';

export { ramp };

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

/** What there is to see: a star, the ball of gas of an explosion, or what is left of a star. */
export type StarKind = 'star' | 'fireball' | 'neutron-star' | 'black-hole';

/** Gas around a star that has thrown it off. */
export interface GasShell {
  kind: 'planetary' | 'wreck';
  /** km */
  radius: number;
  /** 0 to 1, for both. */
  strength: number;
  /** Whether the gas glows itself, rather than only scatters the light of the star. */
  glow: number;
}

export interface Stage extends PacedStage {
  /** What its plasma does. */
  plasma: string;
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
  sinceBirth?: (age: number) => number;
  kindAt?: (age: number) => StarKind;
  gas?: (age: number) => GasShell | null;
  stages: readonly Omit<Stage, 'start'>[];
}

/** Even steps in the logarithm. A black hole gives no light at all. */
const between = (from: number, to: number, share: number): number =>
  from === to ? from : from * (to / from) ** share;

export function tellLife(record: LifeRecord) {
  const { track, restarts } = record;
  const ages = track.map(([age]) => age);
  const firstAge = ages[0];
  const lastAge = ages[ages.length - 1];

  const pacing = tellStages<Stage>(record.stages, firstAge);
  const { stages, seconds } = pacing;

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

  return {
    ...record,
    firstAge,
    lastAge,
    /** Where the story opens. */
    opening: record.landmark?.age ?? firstAge,
    stages,
    stageStarts: pacing.stageStarts,
    seconds,
    /** The whole record, for drawing it as a line. */
    whole: ages.map(stateAt),
    stateAt,
    /** The age that the story has reached after some seconds. */
    ageAt: pacing.momentAt,
    secondsAt: pacing.secondsAt,
    stageAt: pacing.stageAt,
    /** Years that go by per second of the story. */
    yearsPerSecond: pacing.perSecond,
    kindAt: record.kindAt ?? ((): StarKind => 'star'),
    gas: record.gas ?? ((): GasShell | null => null),
    sinceBirth: record.sinceBirth ?? ((age: number) => age),
  };
}

export type StarLife = ReturnType<typeof tellLife>;
