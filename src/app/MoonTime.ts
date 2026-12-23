import { StagedTime } from '@/app/TimeControl.ts';
import { moonStory } from '@/core/moon/story.ts';

/** The place in the story of the Moon. */
export class MoonTime extends StagedTime {
  protected get length(): number {
    return moonStory.seconds;
  }

  /** Days since the two planets touched. */
  get moment(): number {
    return moonStory.momentAt(this.seconds);
  }

  setMoment(moment: number): void {
    if (Number.isFinite(moment)) this.seek(moonStory.secondsAt(moment));
  }

  now(): void {
    this.seek(0);
  }
}
