/** A time that the time bar can start, stop, speed up and turn around. Each kind of view has its own. */
export abstract class TimeControl {
  playing: boolean;
  /** How fast it runs, in a unit of its own. Negative runs backwards. */
  rate: number;

  constructor(playing: boolean, rate: number) {
    this.playing = playing;
    this.rate = rate;
  }

  /** Moves on, called in every frame. */
  abstract advance(realSeconds: number): void;

  /** Goes back to where this time usually starts. */
  abstract now(): void;

  setRate(rate: number): void {
    this.rate = rate;
  }

  reverse(): void {
    this.rate = -this.rate;
  }

  togglePlaying(): void {
    this.playing = !this.playing;
  }
}

/** A time that only runs while its view is open. The clock of the solar system goes on without it. */
export abstract class StoryTime extends TimeControl {
  active = false;
}

/** A story that is told in stages, in real seconds at the usual pace. Its rate is a multiple of that pace. */
export abstract class StagedTime extends StoryTime {
  /** Seconds into the story. */
  seconds = 0;
  /** Distance at which the story puts the camera, before the user zooms, km. */
  shot = 1;

  constructor(playing: boolean) {
    super(playing, 1);
  }

  /** How long the story takes, seconds. */
  protected abstract get length(): number;

  /** Stops at either end. */
  advance(realSeconds: number): void {
    if (!this.active || !this.playing) return;
    this.seek(this.seconds + this.rate * realSeconds);
    if (this.rate > 0 ? this.seconds >= this.length : this.seconds <= 0) this.playing = false;
  }

  seek(seconds: number): void {
    if (Number.isFinite(seconds)) this.seconds = Math.min(this.length, Math.max(0, seconds));
  }

  /** At the end, playing again starts over. */
  override togglePlaying(): void {
    super.togglePlaying();
    if (!this.playing) return;
    if (this.rate > 0 && this.seconds >= this.length) this.seconds = 0;
    else if (this.rate < 0 && this.seconds <= 0) this.seconds = this.length;
  }
}
