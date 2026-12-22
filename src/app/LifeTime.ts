import type { TimeControl } from '@/app/SimulationClock.ts';
import type { StarLife } from '@/core/stars/starLife.ts';
import { sunLife } from '@/core/stars/sunLife.ts';

/** The place in the story of the life of a star. Its rate is a multiple of the story's own pace. */
export class LifeTime implements TimeControl {
  /** Whose life it is. */
  story: StarLife = sunLife;
  /** Seconds into the story. */
  seconds = sunLife.secondsAt(sunLife.opening);
  rate = 1;
  playing: boolean;
  /** Whether the story is on screen. */
  active = false;
  /** Distance at which the story puts the camera, before the user zooms, km. Moves smoothly, see life.ts. */
  shot = 1;

  constructor(playing: boolean) {
    this.playing = playing;
  }

  /** Age of the star, years. */
  get age(): number {
    return this.story.ageAt(this.seconds);
  }

  /** Stops at either end. */
  advance(realSeconds: number): void {
    if (!this.active || !this.playing) return;
    this.seek(this.seconds + this.rate * realSeconds);
    if (this.rate > 0 ? this.seconds >= this.story.seconds : this.seconds <= 0)
      this.playing = false;
  }

  seek(seconds: number): void {
    if (Number.isFinite(seconds)) this.seconds = Math.min(this.story.seconds, Math.max(0, seconds));
  }

  setAge(age: number): void {
    if (Number.isFinite(age)) this.seek(this.story.secondsAt(age));
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  reverse(): void {
    this.rate = -this.rate;
  }

  /** At the end, playing again starts over. */
  togglePlaying(): void {
    this.playing = !this.playing;
    if (!this.playing) return;
    if (this.rate > 0 && this.seconds >= this.story.seconds) this.seconds = 0;
    else if (this.rate < 0 && this.seconds <= 0) this.seconds = this.story.seconds;
  }

  now(): void {
    this.setAge(this.story.opening);
  }
}
