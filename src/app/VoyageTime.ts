import { ClockStory } from '@/app/ClockStory.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { ramp, smootherstep } from '@/core/stories/stages.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import { voyageStory, yearsAt } from '@/core/voyage/story.ts';

/** A name in the story. */
export interface VoyageMark {
  id: string;
  /** Relative to the camera, km. Without one it stands at the top of the picture. */
  at?: Readonly<Vec3>;
  text: string;
  /** CSS pixels to the right and down from there. */
  by?: readonly [x: number, y: number];
  /**
   * Where it goes if it would end up behind the panel on the right: below or above this place, CSS
   * pixels. Names that stand together need room for the same number of letters.
   */
  tight?: { at?: Readonly<Vec3>; down: number; letters?: number };
  /** Which line of three it is, from -1 to 1. */
  line?: number;
  /** Written even where something else is. */
  needed?: boolean;
}

/** Longer ago than this, the solar system is too small to see, and its clock waits. Years. */
const PLANETS_FROM = 30;
/** So many years before its end, the trails of the planets begin. */
const NEEDED_YEARS = 44;
/** Seconds in which everything goes back to where the story begins. */
const REWIND = 3.2;
/** A jump in the story that is longer than this is played through quickly instead, seconds. */
const JUMP = 1.2;
const LEAP = 2.8;
/** Share of the way back to today that is left after a second, once the story is left. */
const LEFT_AFTER_SECOND = 0.002;

/**
 * The place in the story of how we move through space. It runs through the past until today, and sets the clock of the
 * solar system for the part with the planets.
 */
export class VoyageTime extends ClockStory {
  /** The second of the story that is in view. It follows `seconds`, but never jumps. */
  shown = 0;
  /** On the way to another part of the story: where it left, and seconds since. */
  private leap: { from: number; to: number; elapsed: number } | null = null;
  /** How far everything has gone back in time on the way into the story, from 0 to 1. */
  private back = 0;
  private earliest = -Infinity;
  private opened = 0;
  private rewound = 0;
  /** Names around it. Kept current by the scene. */
  readonly marks: VoyageMark[] = [];

  protected get length(): number {
    return voyageStory.seconds;
  }

  /** How much of the story there is in the picture: from 0 before it to 1, and back once it is left. */
  get share(): number {
    return this.back;
  }

  /** Years from today. 0 outside the story, and never above. */
  get years(): number {
    return this.back === 0 ? 0 : yearsAt(this.shown) * this.back;
  }

  /** The same in millions of years. */
  get myr(): number {
    return this.years / 1e6;
  }

  /** Whether the camera is there, so that the story can begin. */
  get rewinding(): boolean {
    return this.active && this.rewound < 1;
  }

  /** The date that the story ends on: today, unless the planets of the years before it are not known. */
  private get today(): number {
    return Math.max(this.opened, this.earliest);
  }

  get tdb(): number {
    const { dateBefore } = this;
    // On the way in, the planets go from the date on the clock to where the story needs them.
    if (this.rewound < 1 && dateBefore !== null) {
      return dateBefore + (this.dateShown - dateBefore) * smootherstep(this.rewound);
    }
    return this.dateShown;
  }
  private get dateShown(): number {
    const { today } = this;
    const years = yearsAt(this.shown);
    return years < -PLANETS_FROM ? today : today + years * DAYS_PER_JULIAN_YEAR;
  }

  get place(): ReturnType<typeof voyageStory.at> {
    return voyageStory.at(this.shown);
  }

  /** Days that go by in a second. */
  get pace(): number {
    return voyageStory.perSecond(this.shown) * this.rate * DAYS_PER_JULIAN_YEAR;
  }

  /** The clock only runs while the planets are in view. */
  override get clockRate(): number {
    return this.years < -PLANETS_FROM ? 0 : super.clockRate;
  }

  /**
   * The first date of the planets that the story needs, with their trails.
   * @param known from when on their places are known
   */
  planetsFrom(known: number): number {
    const before = NEEDED_YEARS * DAYS_PER_JULIAN_YEAR;
    this.earliest = known + before;
    return this.today - before;
  }

  override borrowClock(clock: SimulationClock): void {
    this.opened = utcMsToTdb(Date.now());
    super.borrowClock(clock);
  }

  /** The first frame of the story, before the camera leaves. */
  begin(): void {
    this.shown = this.seconds;
    this.leap = null;
  }

  /** Shows a place in the story at once, without the way there. */
  stand(): void {
    this.begin();
    this.back = this.rewound = 1;
  }

  /** On the way in: everything goes back in time, by and by. */
  rewind(realSeconds: number): void {
    this.rewound = Math.min(1, this.rewound + realSeconds / REWIND);
    this.back = Math.max(this.back, smootherstep(this.rewound));
  }

  /** Brings what is in view to where the story is. */
  follow(realSeconds: number): void {
    // Also when somebody picks yet another part on the way there.
    if (Math.abs(this.seconds - (this.leap?.to ?? this.shown)) > JUMP) {
      this.leap = { from: this.shown, to: this.seconds, elapsed: 0 };
    }
    const { leap } = this;
    if (!leap) {
      this.shown = this.seconds;
      return;
    }
    leap.elapsed += realSeconds;
    const share = smootherstep(ramp(leap.elapsed, 0, LEAP));
    this.shown = leap.from + (this.seconds - leap.from) * share;
    if (share === 1) this.leap = null;
  }

  get leaping(): boolean {
    return this.leap !== null;
  }

  /** Once the story is left, everything returns to where it is today. */
  fade(realSeconds: number): void {
    if (this.back === 0) return;
    this.back *= LEFT_AFTER_SECOND ** realSeconds;
    if (this.years > -1) this.back = 0;
  }

  override giveClockBack(clock: SimulationClock): void {
    super.giveClockBack(clock);
    this.leap = null;
    this.rewound = 0;
  }

  now(): void {
    this.seek(0);
  }
}
