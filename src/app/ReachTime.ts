import type { CameraPose } from '@/app/CameraRig.ts';
import { REAL_TIME } from '@/app/speeds.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { COUNTDOWN, flash } from '@/core/reach/flash.ts';
import { lookBack } from '@/core/reach/lookBack.ts';
import { tellRadio } from '@/core/reach/radio.ts';
import type { Course } from '@/core/stories/course.ts';
import { utcMsToTdb } from '@/core/time/index.ts';
import type { ReachId } from '@/state/settings.ts';

/** What the clock of the solar system was doing before the story took it over. */
interface Held {
  tdb: number;
  rate: number;
  playing: boolean;
}

/** The place in the story of how far our light and our radio waves reach. */
export class ReachTime extends StagedTime {
  id: ReachId = 'flash';
  /** The real date on which the page was opened, in TDB days. That is when others look, or hear us. */
  readonly todayTdb = utcMsToTdb(Date.now());
  /** The same as a year, with the part of it that is over. */
  readonly today = 2000 + this.todayTdb / DAYS_PER_JULIAN_YEAR;
  /** Where the Earth was when the light left, km from the middle of the solar system. */
  readonly origin: Vec3 = [0, 0, 0];
  /** Seconds that light needs from there to each planet. */
  readonly lightTimes = new Map<string, number>();
  held: Held | null = null;
  /** The second of the story, and the angles, for which the camera was last moved. */
  filmed = 0;
  turned: Pick<CameraPose, 'yaw' | 'pitch'> = { yaw: 0, pitch: 0 };
  private readonly courses: Readonly<Record<ReachId, Course>> = {
    flash,
    radio: tellRadio(this.today),
    seen: lookBack,
  };

  get course(): Course {
    return this.courses[this.id];
  }

  /** Seconds since the flash left, the year in which our radio is followed, or years that others look back. */
  get value(): number {
    return this.course.valueAt(this.seconds);
  }

  protected get length(): number {
    return this.course.seconds;
  }

  /** Whether each second of the story is a second for the flash. */
  get isReal(): boolean {
    return this.id === 'flash' && Math.abs(this.rate) === REAL_TIME;
  }

  override advance(realSeconds: number): void {
    if (!this.isReal) return super.advance(realSeconds);
    if (!this.active || !this.playing) return;
    const step = Math.sign(this.rate) * realSeconds;
    // Before the flash there is nothing to measure the time by.
    if (this.seconds + step <= COUNTDOWN) this.seek(this.seconds + step);
    else this.seek(this.course.secondsAt(Math.max(0, this.value + step)));
  }

  /** To today for the radio waves. The other two start here. */
  now(): void {
    this.seconds = this.id === 'radio' ? this.course.secondsAt(this.today) : 0;
  }
}
