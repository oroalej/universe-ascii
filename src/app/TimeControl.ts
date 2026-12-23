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
