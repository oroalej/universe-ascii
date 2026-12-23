import { StagedTime } from '@/app/TimeControl.ts';
import {
  type FallStory,
  placeAfter,
  seenAt,
  seenPlace,
  theirs,
  yours,
} from '@/core/gravity/fallStory.ts';
import { timeLeft } from '@/core/gravity/freeFall.ts';
import { GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';

/** From where the fall can be seen: with your own eyes, from right beside you, or from far away. */
export type FallViewId = 'eyes' | 'tides' | 'far';

/** Just outside the horizon: the last of you that can be seen from far away. */
const LAST_SEEN = 2.02;

/** The place in the story of your fall into a black hole. Seen from far away it runs by another clock. */
export class FallTime extends StagedTime {
  story: FallStory = yours;

  protected get length(): number {
    return this.story.seconds;
  }

  /** Seconds until the end by your clock, below zero, or seconds since the start by the far one. */
  get moment(): number {
    return this.story.momentAt(this.seconds);
  }

  /** How far from the middle you are, or are seen, in G M / c^2. */
  get radius(): number {
    return this.story.id === 'yours' ? placeAfter(-this.moment) : seenPlace(this.moment);
  }

  /** Tells the story by the clock of another view, from the same point of the fall on. */
  tellFor(view: FallViewId): void {
    const story = view === 'far' ? theirs : yours;
    if (story === this.story) return;
    const { radius } = this;
    this.story = story;
    this.seek(
      story.secondsAt(
        story === theirs
          ? seenAt(Math.max(LAST_SEEN, radius))
          : -timeLeft(radius) * GRAVITATIONAL_SECONDS,
      ),
    );
  }

  now(): void {
    this.seek(0);
  }
}
