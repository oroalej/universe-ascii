import { StagedTime } from '@/app/TimeControl.ts';
import type { SharedView } from '@/app/shareLink.ts';
import { FIRST_DAYS, HOUR } from '@/core/earth/impact.ts';
import { earthStory } from '@/core/earth/story.ts';

/** The place in the story of the Earth, from its birth to today. */
export class EarthTime extends StagedTime {
  readonly story = earthStory;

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
