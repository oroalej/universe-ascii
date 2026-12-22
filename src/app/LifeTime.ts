import type { TimeControl } from '@/app/SimulationClock.ts';
import { ageAt, secondsAt, STORY_SECONDS, TODAY } from '@/core/stars/sunLife.ts';

/** The place in the story of the Sun's life. Its rate is a multiple of the story's own pace. */
export class LifeTime implements TimeControl {
  /** Seconds into the story. */
  seconds = secondsAt(TODAY);
  rate = 1;
  playing: boolean;
  /** Whether the story is on screen. */
  active = false;
  /** Distance at which the story puts the camera, before the user zooms, km. Moves smoothly, see life.ts. */
  shot = 1;

  constructor(playing: boolean) {
    this.playing = playing;
  }

  /** Age of the Sun, years. */
  get age(): number {
    return ageAt(this.seconds);
  }

  /** Stops at either end. */
  advance(realSeconds: number): void {
    if (!this.active || !this.playing) return;
    this.seek(this.seconds + this.rate * realSeconds);
    if (this.rate > 0 ? this.seconds >= STORY_SECONDS : this.seconds <= 0) this.playing = false;
  }

  seek(seconds: number): void {
    if (Number.isFinite(seconds)) this.seconds = Math.min(STORY_SECONDS, Math.max(0, seconds));
  }

  setAge(age: number): void {
    if (Number.isFinite(age)) this.seek(secondsAt(age));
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
    if (this.rate > 0 && this.seconds >= STORY_SECONDS) this.seconds = 0;
    else if (this.rate < 0 && this.seconds <= 0) this.seconds = STORY_SECONDS;
  }

  now(): void {
    this.setAge(TODAY);
  }
}
