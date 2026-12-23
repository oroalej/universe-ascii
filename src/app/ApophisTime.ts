import type { Anchored, Shot } from '@/app/apophis.ts';
import { ClockLoan } from '@/app/ClockLoan.ts';
import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { apophisStory } from '@/core/apophis/story.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';

/** A name in the story. */
export interface ApophisMark {
  id: string;
  /** Relative to the camera, km. */
  at: Vec3;
  text: string;
  /** Puts the middle of the name there, and not its start. */
  center?: boolean;
  /** CSS pixels to the right and down from there. */
  by?: readonly [x: number, y: number];
  /** Written even where something else is. */
  needed?: boolean;
}

/** The place in the story of Apophis. It sets the clock of the solar system. */
export class ApophisTime extends StagedTime {
  /** How the camera looks at it at the moment. Null before the first frame. */
  view: (Shot & Anchored) | null = null;
  /** The second of the story that this shows. */
  filmed = 0;
  /** On the way there from another part of the story: how it looked then, and seconds since. */
  leap: { from: Shot & Anchored; elapsed: number } | null = null;
  /** Names around it. Kept current by the scene. */
  readonly marks: ApophisMark[] = [];
  private readonly loan = new ClockLoan();

  protected get length(): number {
    return apophisStory.seconds;
  }

  /** What the clock shows. */
  get tdb(): number {
    return apophisStory.dateAt(this.seconds);
  }

  /** Days from the closest approach. */
  get days(): number {
    return apophisStory.valueAt(this.seconds);
  }

  /** Which stage it is, and seconds since that began. */
  get place(): ReturnType<typeof apophisStory.at> {
    return apophisStory.at(this.seconds);
  }

  /** Simulated seconds per second at the moment. */
  get clockRate(): number {
    return this.playing ? apophisStory.perSecond(this.seconds) * this.rate * SECONDS_PER_DAY : 0;
  }

  /** Keeps what the clock showed when the story opened. */
  borrowClock(clock: SimulationClock): void {
    this.loan.borrow(clock);
  }

  /** Once the story is left, the clock goes on where it was, unless it was just set to another date. */
  giveClockBack(clock: SimulationClock): void {
    this.active = false;
    this.view = null;
    this.leap = null;
    this.loan.giveBack(clock, this.tdb);
  }

  now(): void {
    this.seek(0);
  }
}
