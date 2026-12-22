import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** What the time bar can do, with the clock or with the map of nearby stars. */
export interface TimeControl {
  playing: boolean;
  /** Negative runs backwards. */
  rate: number;
  setRate(rate: number): void;
  reverse(): void;
  togglePlaying(): void;
  now(): void;
}

/** Simulation time, kept in TDB days since J2000. */
export class SimulationClock implements TimeControl {
  tdb = utcMsToTdb(Date.now());
  /** Simulated seconds per real second. Negative runs backwards. */
  rate = 1;
  playing = true;
  private readonly start: number;
  private readonly end: number;

  constructor(start: number, end: number) {
    this.start = start;
    this.end = end;
  }

  advance(realSeconds: number): void {
    if (this.playing) this.set(this.tdb + (realSeconds * this.rate) / SECONDS_PER_DAY);
  }

  /** Dates outside the ephemeris are clamped to its first or last day. */
  set(tdb: number): void {
    if (Number.isFinite(tdb)) this.tdb = Math.min(this.end, Math.max(this.start, tdb));
  }

  setRate(rate: number): void {
    this.rate = rate;
  }

  reverse(): void {
    this.rate = -this.rate;
  }

  togglePlaying(): void {
    this.playing = !this.playing;
  }

  now(): void {
    this.set(utcMsToTdb(Date.now()));
  }

  get atLimit(): boolean {
    return this.tdb <= this.start || this.tdb >= this.end;
  }
}
