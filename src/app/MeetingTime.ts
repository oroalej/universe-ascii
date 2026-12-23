import type { Simulation } from '@/app/Simulation.ts';
import { StoryTime } from '@/app/TimeControl.ts';
import { ramp } from '@/app/winds.ts';
import { myrAt, type Outcome, outcomes, secondsAt, stageAt } from '@/core/galaxy/meeting.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';

/** Seconds in which the two galaxies of the story take the place of the usual ones, and back. */
const FADE_SECONDS = 0.8;

/** The place in the story of the Milky Way and Andromeda. Its rate is a multiple of the story's own pace. */
export class MeetingTime extends StoryTime {
  outcome: Outcome = outcomes.merge;
  /** Seconds into the story. */
  seconds = 0;
  /** How much the galaxies of the story show instead of the usual ones, 0 to 1. */
  shown = 0;

  constructor(playing: boolean) {
    super(playing, 1);
  }

  /** Millions of years from today. */
  get myr(): number {
    return myrAt(this.outcome, this.seconds);
  }

  /** Years that go by per second at the usual rate. */
  get yearsPerSecond(): number {
    const { start, end, seconds } = stageAt(this.outcome, this.myr);
    return ((end - start) / seconds) * 1e6;
  }

  /** Stops at either end. */
  advance(realSeconds: number): void {
    if (!this.active || !this.playing) return;
    this.seek(this.seconds + this.rate * realSeconds);
    if (this.rate > 0 ? this.seconds >= this.outcome.seconds : this.seconds <= 0)
      this.playing = false;
  }

  fade(realSeconds: number): void {
    const step = realSeconds / FADE_SECONDS;
    this.shown = Math.min(1, Math.max(0, this.shown + (this.active ? step : -step)));
  }

  seek(seconds: number): void {
    if (Number.isFinite(seconds))
      this.seconds = Math.min(this.outcome.seconds, Math.max(0, seconds));
  }

  setMyr(myr: number): void {
    if (Number.isFinite(myr)) this.seek(secondsAt(this.outcome, myr));
  }

  /** At the end, playing again starts over. */
  override togglePlaying(): void {
    super.togglePlaying();
    if (!this.playing) return;
    if (this.rate > 0 && this.seconds >= this.outcome.seconds) this.seconds = 0;
    else if (this.rate < 0 && this.seconds <= 0) this.seconds = this.outcome.seconds;
  }

  now(): void {
    this.seconds = 0;
  }
}

/** On the way in from a place inside the Milky Way, the camera has to be out of it first. */
const ARRIVAL = [60 * KPC_KM, 220 * KPC_KM];

/** How much of the story shows from where the camera is, 0 to 1. */
export function meetingStrength({ meetingTime, rig }: Simulation): number {
  if (meetingTime.shown === 0) return 0;
  return meetingTime.shown * (rig.flying ? ramp(rig.distance, ARRIVAL) : 1);
}
