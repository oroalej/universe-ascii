import { StagedTime } from '@/app/TimeControl.ts';
import { type TideStory, tideStories } from '@/core/tides/index.ts';

/** The place in the story of a star or a moon that is torn apart. */
export class TideTime extends StagedTime {
  story: TideStory = tideStories.star;

  protected get length(): number {
    return this.story.seconds;
  }

  /** Days from the closest approach of the star, or from the end of the moon. */
  get moment(): number {
    return this.story.momentAt(this.seconds);
  }

  setMoment(moment: number): void {
    if (Number.isFinite(moment)) this.seek(this.story.secondsAt(moment));
  }

  now(): void {
    this.seek(0);
  }
}
