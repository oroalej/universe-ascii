import { StagedTime } from '@/app/TimeControl.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';

/** The place in the story of the life of a star. */
export class LifeTime extends StagedTime {
  /** Whose life it is. */
  story: StarLife = sunLife;
  override seconds = sunLife.secondsAt(sunLife.opening);

  protected get length(): number {
    return this.story.seconds;
  }

  /** Age of the star, years. */
  get age(): number {
    return this.story.ageAt(this.seconds);
  }

  setAge(age: number): void {
    if (Number.isFinite(age)) this.seek(this.story.secondsAt(age));
  }

  now(): void {
    this.setAge(this.story.opening);
  }
}
