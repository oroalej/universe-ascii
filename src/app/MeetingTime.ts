import type { Simulation } from '@/app/Simulation.ts';
import { StagedTime } from '@/app/TimeControl.ts';
import { ramp } from '@/app/winds.ts';
import { myrAt, type Outcome, outcomes, paceAt, secondsAt } from '@/core/galaxy/meeting.ts';
import { KPC_KM } from '@/core/physics/galacticOrbit.ts';

/** Seconds in which the two galaxies of the story take the place of the usual ones, and back. */
const FADE_SECONDS = 0.8;

/** The place in the story of the Milky Way and Andromeda. */
export class MeetingTime extends StagedTime {
  outcome: Outcome = outcomes.merge;
  /** How much the galaxies of the story show instead of the usual ones, 0 to 1. */
  shown = 0;

  protected get length(): number {
    return this.outcome.seconds;
  }

  /** Millions of years from today. */
  get myr(): number {
    return myrAt(this.outcome, this.seconds);
  }

  /** Years that go by per second at the usual rate, without digits that change all the time. */
  get yearsPerSecond(): number {
    return Number((paceAt(this.outcome, this.seconds) * 1e6).toPrecision(2));
  }

  fade(realSeconds: number): void {
    const step = realSeconds / FADE_SECONDS;
    this.shown = Math.min(1, Math.max(0, this.shown + (this.active ? step : -step)));
  }

  setMyr(myr: number): void {
    if (Number.isFinite(myr)) this.seek(secondsAt(this.outcome, myr));
  }

  now(): void {
    this.seek(0);
  }
}

/** On the way in from a place inside the Milky Way, the camera has to be out of it first. */
const ARRIVAL = [60 * KPC_KM, 220 * KPC_KM];

/** How much of the story shows from where the camera is, 0 to 1. */
export function meetingStrength({ meetingTime, rig }: Simulation): number {
  if (meetingTime.shown === 0) return 0;
  return meetingTime.shown * (rig.flying ? ramp(rig.distance, ARRIVAL) : 1);
}
