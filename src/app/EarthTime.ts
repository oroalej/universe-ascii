import { StagedTime } from '@/app/TimeControl.ts';
import type { SharedView } from '@/app/shareLink.ts';
import { FIRST_DAYS, HOUR } from '@/core/earth/impact.ts';
import { earthStory } from '@/core/earth/story.ts';

/** The place in the story of the Earth, from its birth to today. */
export class EarthTime extends StagedTime {
  readonly story = earthStory;
  /** The part of the story that the picture comes from after a jump, and how far it has got since. */
  private left = { seconds: 0, share: 1 };

  /** Real seconds in which one picture turns into the other, and a step that is too long to be playing. */
  private static readonly DISSOLVES = { over: 1.8, from: 1.2 };

  /** What is seen: two parts of the story after a jump, by how much of each. */
  get seen(): { before: number; share: number } {
    const { seconds, share } = this.left;
    return { before: seconds, share: share * share * (3 - 2 * share) };
  }

  override seek(seconds: number): void {
    const from = this.seconds;
    super.seek(seconds);
    if (this.active && Math.abs(this.seconds - from) > EarthTime.DISSOLVES.from) {
      this.left = { seconds: from, share: 0 };
    }
  }

  override advance(realSeconds: number): void {
    super.advance(realSeconds);
    const { left } = this;
    left.share = Math.min(1, left.share + realSeconds / EarthTime.DISSOLVES.over);
  }

  protected get length(): number {
    return this.story.seconds;
  }

  /** Years from today. */
  get moment(): number {
    return this.story.momentAt(this.seconds);
  }

  /** Seconds since the asteroid hit that ended the age of the dinosaurs. */
  get sinceImpact(): number {
    return this.story.sinceImpact(this.seconds);
  }

  /** Years from today, and seconds since the impact, at a second of the story. */
  whenAt = (seconds: number): [moment: number, sinceImpact: number] => [
    this.story.momentAt(seconds),
    this.story.sinceImpact(seconds),
  ];

  /** The moment for a link: hours in the first days after the impact, for which years are too coarse. */
  get shared(): NonNullable<SharedView['earth']> {
    const { sinceImpact } = this;
    const close = sinceImpact > -FIRST_DAYS.approach && sinceImpact < FIRST_DAYS.until;
    return { years: this.moment, hours: close ? sinceImpact / HOUR : null };
  }

  setMoment(moment: number): void {
    if (Number.isFinite(moment)) this.seek(this.story.secondsAt(moment));
  }

  now(): void {
    this.seek(0);
  }
}
