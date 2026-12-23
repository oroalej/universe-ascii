import type { Vec3 } from '@/core/math/vec3.ts';
import type { Pass } from '@/core/missions/asteroids.ts';

/** Ids are used in links. */
export type MissionId =
  'apollo-11' | 'cassini' | 'rosetta' | 'artemis-2' | 'starship-moon' | 'starship-mars';

/** What a craft looks like in one part of its flight. */
export type CraftLook =
  | (
      | 'launch-tower'
      | 'saturn-v'
      | 'saturn-v-upper'
      | 'saturn-v-bare'
      | 'third-stage'
      | 'turnaround'
    )
  | (
      | 'apollo-stack'
      | 'apollo-docked'
      | 'apollo-reunited'
      | 'columbia'
      | 'capsule'
      | 'drogues'
      | 'parachutes'
      | 'afloat'
    )
  | ('eagle' | 'eagle-landed' | 'eagle-upper' | 'eagle-base' | 'tranquility')
  | ('mobile-launcher' | 'sls' | 'sls-core' | 'sls-bare' | 'icps-orion' | 'icps')
  | ('orion' | 'orion-capsule' | 'orion-burnt' | 'orion-drogues' | 'orion-mains' | 'orion-afloat')
  | (
      | 'cassini-huygens'
      | 'cassini-breaking'
      | 'cassini'
      | 'huygens'
      | 'huygens-parachute'
      | 'huygens-landed'
      | 'rosetta-philae'
      | 'rosetta'
      | 'philae'
      | 'abydos'
      | 'sais'
      | 'steins'
      | 'lutetia'
    )
  | ('starship-tower' | 'moon-stack' | 'super-heavy' | 'super-heavy-landing')
  | ('moon-starship' | 'moon-starship-landing' | 'moon-starship-landed' | 'depot' | 'tanker')
  | ('starship' | 'starship-entry' | 'starship-landing' | 'starship-landed')
  | ('moon-base' | 'mars-base');

/** From one moment on. All dates are TDB days since J2000. */
interface Phase {
  from: number;
  /** When the clock of its look starts, if that is not when it begins. */
  since?: number;
  look: CraftLook;
  name: string;
}

/** Something that flies in a mission, and has a path of its own. */
export interface Craft {
  /** Of its path in the ephemeris pack of the mission. */
  id: string;
  /** In order of time. */
  phases: readonly Phase[];
  /** When its main engine ran: from, to. Only burns long enough to be seen in the replay. */
  burns: readonly (readonly [from: number, to: number])[];
  /**
   * Its path and the ground do not quite meet: so many km are taken off its height at these dates, in between a share of
   * that, and nothing before the first of them.
   */
  lowers?: readonly (readonly [tdb: number, by: number])[];
  /**
   * Its path ends next to another craft. It comes closer over the last s, until their middles are this many km apart, as
   * they are when they have docked.
   */
  docks?: { with: string; at: number; over: number; apart: number };
  /**
   * It has no path of its own, but follows another craft on the same way, this many km behind it at these dates. In
   * between it closes in or falls back evenly.
   */
  trails?: { of: string; gaps: readonly (readonly [tdb: number, km: number])[] };
  /**
   * It has no path of its own, but flies next to another craft: so many km ahead of it, to its left and above it at these
   * dates, as seen from the body of the stage. It rests at each of these places for a moment. Docked nose to nose, from the
   * second to the third of four dates, it turns with the other one. Between the others it slides into and out of that.
   */
  beside?: {
    of: string;
    places: readonly (readonly [tdb: number, place: Readonly<Vec3>])[];
    docked?: readonly [close: number, docked: number, off: number, apart: number];
  };
  /** An asteroid that goes by another craft, on a straight line for as long as it is in view. */
  passes?: Pass;
  /** When it stood somewhere, in the order of time if there is more than one place. */
  rest?: Rest | readonly Rest[];
}

/** Stands on the ground of a body, at the place that a craft had reached by a date. */
export interface Rest {
  from: number;
  to: number;
  on: string;
  of: string;
  at: number;
  /** Stays as high as that craft was, such as on a platform, and not on the ground itself. */
  aloft?: boolean;
  /** How much of the sunlight gets past what stands there, 0 to 1. */
  shade?: number;
}

/** Where a craft stands at a date, if it does. */
export const standsAt = ({ rest = [] }: Craft, tdb: number): Rest | undefined =>
  [rest].flat().find(({ from, to }) => tdb >= from && tdb < to);

/** One chapter of the story, up to the start of the next. */
export interface MissionStage {
  id: string;
  /** Short enough for the time bar. */
  name: string;
  start: number;
  /** How long the replay takes for it. */
  seconds: number;
  /** Dates to reach on the way, as seconds since the start of the stage and the date. They slow down what matters. */
  beats?: readonly (readonly [seconds: number, tdb: number])[];
  /** The craft that it is about. */
  craft: string;
  /** The body from which distance and speed are counted, and around which the path is drawn. */
  center: string;
  /** Shown instead of the date, where years of building go by in minutes. */
  when?: string;
  /** What is published about a stage without a date. The card shows this instead of heights and speeds. */
  facts?: readonly [name: string, value: string][];
  text: string;
}

/** A mission that has not flown yet. Its dates are examples, and all of it may still change. */
export interface Plan {
  /** The day of the plans that are shown, such as "December 2026". */
  asOf: string;
  /** When this may happen, as those who plan it say: a whole sentence. */
  hoped: string;
}

/** A place on the way that gets a name on the path. */
export interface MissionMark {
  tdb: number;
  label: string;
}

export interface MissionStory {
  id: MissionId;
  /** For the button on the card. */
  name: string;
  title: string;
  /** The moment from which mission time counts. */
  launch: number;
  /** Where the known path ends. */
  end: number;
  craft: readonly Craft[];
  stages: readonly MissionStage[];
  marks: readonly MissionMark[];
  /** Only for a mission that has not flown yet. */
  planned?: Plan;
}

/**
 * A mission as a film: years between the planets go by in seconds, and a landing takes half a minute. The speed of time
 * changes smoothly from stage to stage.
 */
export class Mission {
  readonly id: MissionId;
  readonly name: string;
  readonly title: string;
  readonly launch: number;
  readonly end: number;
  readonly craft: readonly Craft[];
  readonly stages: readonly MissionStage[];
  readonly marks: readonly MissionMark[];
  readonly planned: Plan | undefined;
  /** Length of the replay, seconds. */
  readonly seconds: number;
  /** Seconds at which each stage starts, and the end. */
  readonly stageStarts: readonly number[];
  /** Places in the replay with a known date, their dates, and the days per second there. */
  private readonly places: readonly number[];
  private readonly dates: readonly number[];
  private readonly speeds: readonly number[];

  constructor({ id, name, title, launch, end, craft, stages, marks, planned }: MissionStory) {
    this.id = id;
    this.name = name;
    this.title = title;
    this.launch = launch;
    this.end = end;
    this.craft = craft;
    this.stages = stages;
    this.marks = marks;
    this.planned = planned;
    const starts = [0];
    for (const stage of stages) starts.push(starts[starts.length - 1] + stage.seconds);
    this.stageStarts = starts;
    this.seconds = starts[starts.length - 1];
    const keys = stages.flatMap(({ start, beats = [] }, i) => [
      [starts[i], start],
      ...beats.map(([seconds, tdb]) => [starts[i] + seconds, tdb]),
    ]);
    keys.push([this.seconds, end]);
    this.places = keys.map(([seconds]) => seconds);
    this.dates = keys.map(([, tdb]) => tdb);
    this.speeds = speedsBetween(this.places, this.dates);
  }

  /** Index of the stage at a place in the replay. */
  indexAt(seconds: number): number {
    return partAt(this.stageStarts, seconds);
  }

  /** The date at a place in the replay. */
  dateAt(seconds: number): number {
    const { i, s, h } = this.placeOf(seconds);
    const { dates, speeds } = this;
    return (
      (1 + 2 * s) * (1 - s) ** 2 * dates[i] +
      s * (1 - s) ** 2 * h * speeds[i] +
      s * s * (3 - 2 * s) * dates[i + 1] +
      s * s * (s - 1) * h * speeds[i + 1]
    );
  }

  /** How fast the dates go by, in days per second. */
  speedAt(seconds: number): number {
    const { i, s, h } = this.placeOf(seconds);
    const { dates, speeds } = this;
    return (
      ((6 * s * (1 - s)) / h) * (dates[i + 1] - dates[i]) +
      (1 - s) * (1 - 3 * s) * speeds[i] +
      s * (3 * s - 2) * speeds[i + 1]
    );
  }

  /** Where in the replay a date comes. */
  secondsAt(tdb: number): number {
    let low = 0;
    let high = this.seconds;
    if (tdb <= this.dates[0]) return low;
    if (tdb >= this.end) return high;
    // The dates only ever go up.
    for (let i = 0; i < 60; i++) {
      const middle = (low + high) / 2;
      if (this.dateAt(middle) < tdb) low = middle;
      else high = middle;
    }
    return high;
  }

  private placeOf(seconds: number): { i: number; s: number; h: number } {
    const at = Math.min(this.seconds, Math.max(0, seconds));
    const i = partAt(this.places, at);
    const h = this.places[i + 1] - this.places[i];
    return { i, s: (at - this.places[i]) / h, h };
  }
}

/** Index of the part between two of these places, the last included. */
function partAt(places: readonly number[], at: number): number {
  const next = places.findIndex((place) => place > at);
  return next === -1 ? places.length - 2 : Math.max(0, next - 1);
}

/** Slopes that keep a curve through points from ever going back: Fritsch & Butland 1984. */
function speedsBetween(at: readonly number[], values: readonly number[]): number[] {
  const slope = (i: number) => (values[i + 1] - values[i]) / (at[i + 1] - at[i]);
  const last = at.length - 1;
  return at.map((_, i) => {
    if (i === 0) return slope(0);
    if (i === last) return slope(last - 1);
    const before = at[i] - at[i - 1];
    const after = at[i + 1] - at[i];
    const total = 3 * (before + after);
    return total / ((2 * after + before) / slope(i - 1) + (after + 2 * before) / slope(i));
  });
}

/** What a craft looks like at a date, and what it is called. */
export const phaseAt = ({ phases }: Craft, tdb: number): Craft['phases'][number] =>
  phases.findLast(({ from }) => tdb >= from) ?? phases[0];

/** The burn of its main engine that is going on, if any. */
export const burnAt = ({ burns }: Craft, tdb: number): Craft['burns'][number] | undefined =>
  burns.find(([from, to]) => tdb >= from && tdb <= to);
