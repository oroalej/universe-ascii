import type { SimulationClock } from '@/app/SimulationClock.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { type Mission, type MissionStage, missions } from '@/core/missions/index.ts';

/** The place in the replay of a space mission. While it runs, the clock of the solar system follows it. */
export class MissionTime extends StagedTime {
  story: Mission = missions[0];
  /** What the clock did before the replay took it over. */
  private before: { rate: number; playing: boolean } | null = null;

  protected get length(): number {
    return this.story.seconds;
  }

  /** The date in the replay. */
  get tdb(): number {
    return this.story.dateAt(this.seconds);
  }

  get stage(): MissionStage {
    return this.story.stages[this.story.indexAt(this.seconds)];
  }

  /** Simulated seconds that go by in a second. */
  get pace(): number {
    return this.story.speedAt(this.seconds) * SECONDS_PER_DAY * this.rate;
  }

  setDate(tdb: number): void {
    if (Number.isFinite(tdb)) this.seek(this.story.secondsAt(tdb));
  }

  /** From the launch. */
  now(): void {
    this.seconds = 0;
  }

  /** Takes the clock along. Everything in the solar system then moves by itself. */
  drive(clock: SimulationClock): void {
    this.before ??= { rate: clock.rate, playing: clock.playing };
    clock.set(this.tdb);
    clock.setRate(this.pace);
    clock.playing = this.playing;
  }

  /** Gives the clock back as it was, but on the date that the replay got to. */
  release(clock: SimulationClock): void {
    this.active = false;
    if (!this.before) return;
    clock.setRate(this.before.rate);
    clock.playing = this.before.playing;
    this.before = null;
  }
}
