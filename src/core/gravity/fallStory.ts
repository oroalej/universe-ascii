import { GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';
import { arrivalOf, radiusAt, sentFrom, timeLeft } from '@/core/gravity/freeFall.ts';
import { glide } from '@/core/math/glide.ts';
import { indexAt, type PacedStage } from '@/core/stories/stages.ts';

/**
 * Your fall into Sagittarius A*, told twice: by your own clock, and by the clock of somebody far away who watches the
 * light that you send. Distances are in G M / c^2, with the horizon at 2.
 */

/** Where you are let go: a distance of 200, or 100 times that of the horizon. */
export const START_RADIUS = 200;
/** Where the story ends, seconds before the end of the fall. */
const LAST_SECOND = 1e-6;

const toSeconds = (time: number): number => time * GRAVITATIONAL_SECONDS;
/** Seconds on your clock until the end, from a distance. */
export const secondsLeft = (r: number): number => toSeconds(timeLeft(r));
export const placeAfter = (left: number): number => radiusAt(left / GRAVITATIONAL_SECONDS);
/** How long you still have at the horizon, seconds: 28. */
export const INSIDE_SECONDS = secondsLeft(2);
/** The whole fall by your clock, seconds. */
export const FALL_SECONDS = secondsLeft(START_RADIUS);

/** Seconds on the far clock, from when the light of your start arrives there until that from a distance does. */
export const seenAt = (r: number): number => toSeconds(arrivalOf(r) - arrivalOf(START_RADIUS));
/** Where you are seen at a time on the far clock. */
export const seenPlace = (seconds: number): number =>
  seconds <= 0
    ? START_RADIUS
    : sentFrom(seconds / GRAVITATIONAL_SECONDS + arrivalOf(START_RADIUS), START_RADIUS);

interface Leg extends Pick<PacedStage, 'id' | 'name' | 'also' | 'text'> {
  /** Real seconds that it takes. */
  seconds: number;
  /** The moment at its end. */
  end: number;
}

/** Tells legs one after the other. `course` gives the moment at a second of the story, and always rises. */
function tell(
  id: 'yours' | 'theirs',
  start: number,
  legs: readonly Leg[],
  course: (second: number) => number,
) {
  const stages: readonly PacedStage[] = legs.map((leg, i) => ({
    ...leg,
    start: i === 0 ? start : legs[i - 1].end,
  }));
  const stageStarts = legs.map((_, i) =>
    legs.slice(0, i).reduce((sum, leg) => sum + leg.seconds, 0),
  );
  const seconds = legs.reduce((sum, leg) => sum + leg.seconds, 0);
  const momentAt = (second: number): number => course(Math.min(seconds, Math.max(0, second)));
  return {
    id,
    stages,
    stageStarts: stageStarts as readonly number[],
    seconds,
    momentAt,
    secondsAt(moment: number): number {
      let [low, high] = [0, seconds];
      for (let i = 0; i < 50; i++) {
        const middle = (low + high) / 2;
        if (momentAt(middle) < moment) low = middle;
        else high = middle;
      }
      return (low + high) / 2;
    },
    /** By the second of the story, since the last moments are too close together. */
    stageOf: (second: number): PacedStage => stages[indexAt(stageStarts, second)],
    /** How much time goes by per second of the story. */
    perSecond(second: number): number {
      const from = Math.min(seconds - 0.05, Math.max(0, second - 0.025));
      return (momentAt(from + 0.05) - momentAt(from)) / 0.05;
    },
  };
}
export type FallStory = ReturnType<typeof tell>;

const yourLegs: readonly (Omit<Leg, 'end'> & { left: number })[] = [
  {
    id: 'let-go',
    name: 'Letting go',
    text: 'You start 1.3 billion km out and fall, as if from rest far away. The dark disc grows. From here it takes nearly eight hours.',
    seconds: 13,
    left: secondsLeft(40),
  },
  {
    id: 'bent-light',
    name: 'Bent light',
    also: 'gravitational lensing einstein ring accretion disc disk',
    text: 'The hole bends the light around it. You see the far side of the glowing gas above and below the dark disc, and each star twice.',
    seconds: 15,
    left: secondsLeft(10),
  },
  {
    id: 'no-more-orbits',
    name: 'No more orbits',
    also: 'last stable orbit isco photon sphere light circle',
    text: 'Closer than 38 million km nothing can circle the hole, and the gas falls too. At 19 million km light itself could go around in a circle.',
    seconds: 13,
    left: secondsLeft(3.2),
  },
  {
    id: 'horizon',
    name: 'The horizon',
    also: 'event horizon point of no return',
    text: 'You cross the point of no return, and nothing there tells you so. The dark disc is still ahead of you, 84 degrees wide.',
    seconds: 11,
    left: 24,
  },
  {
    id: 'looking-back',
    name: 'Looking back',
    also: 'time dilation outside universe',
    text: 'You are inside. Light still falls in after you, so you see the stars behind you, redder and dimmer. Their clocks seem to tick at half the pace of yours or less.',
    seconds: 15,
    left: 9,
  },
  {
    id: 'inside',
    name: 'Inside',
    also: 'interior of a black hole',
    text: 'The dark covers nearly half of all you see, and the whole sky is squeezed into the rest. Every way you could go now leads to the middle.',
    seconds: 12,
    left: 1,
  },
  {
    id: 'last-second',
    name: 'The last second',
    also: 'spaghettification tidal forces stretched',
    text: 'The tide takes over: your feet are pulled harder than your head. A tenth of a second before the end it starts to hurt.',
    seconds: 13,
    left: secondsLeft(0.012),
  },
  {
    id: 'end',
    name: 'The end',
    also: 'singularity',
    text: 'The tide wins, and all the light of the sky burns in one thin ring around you. Then the theory itself stops working. Nobody knows what is there.',
    seconds: 10,
    left: LAST_SECOND,
  },
];

const ends = yourLegs.map((_, i) =>
  yourLegs.slice(0, i + 1).reduce((sum, leg) => sum + leg.seconds, 0),
);
const leftAt = glide([
  [0, Math.log(FALL_SECONDS)],
  ...yourLegs.map(({ left }, i) => [ends[i], Math.log(left)] as const),
]);

/** By your own clock: seconds until the end of the fall, counted from below zero. */
export const yours: FallStory = tell(
  'yours',
  -FALL_SECONDS,
  yourLegs.map(({ left, ...leg }) => ({ ...leg, end: -left })),
  (second) => -Math.exp(leftAt(second)),
);

/** From here on the far clock runs evenly, so that you can see the fall slow down. */
const SLOW_FROM = 9;
const MINUTE = 60;
const theirLegs: readonly Leg[] = [
  {
    id: 'far-away',
    name: 'Far away',
    text: 'You fall towards the hole, with a lamp that flashes every 30 seconds of your clock. It is drawn enormous here, or it would be invisible.',
    seconds: 13,
    end: seenAt(SLOW_FROM),
  },
  {
    id: 'slower',
    name: 'Slower and slower',
    also: 'time dilation gravitational redshift',
    text: 'Close to the hole your light has a harder and harder way out. The flashes come later and later, and they are redder.',
    seconds: 14,
    end: seenAt(SLOW_FROM) + 10.3 * MINUTE,
  },
  {
    id: 'frozen',
    name: 'Frozen',
    also: 'never crosses the horizon frozen star',
    text: 'From out here you never get to the horizon. Your picture stops just outside of it. By your own clock you are long through.',
    seconds: 9,
    end: seenAt(SLOW_FROM) + 13.3 * MINUTE,
  },
  {
    id: 'gone-dark',
    name: 'Gone dark',
    text: 'Every minute and a half your light arrives 2.7 times slower and redder. It turns from colours to heat and radio, and then nothing is left to see.',
    seconds: 9,
    end: seenAt(SLOW_FROM) + 17.5 * MINUTE,
  },
];
const theirEnds = theirLegs.map((_, i) =>
  theirLegs.slice(0, i + 1).reduce((sum, leg) => sum + leg.seconds, 0),
);
/** Sets how the first leg slows down to the pace of the second, seconds: see `dense` in core/stories/stages.ts. */
const EASE = 100;
const farAway = theirLegs[0];
/** Seconds of the far clock per second of the story, once it runs evenly. */
const EVEN = (theirLegs[1].end - farAway.end) / theirLegs[1].seconds;
const later = glide([
  // One point before and one after, so that it does not stop at either end.
  [farAway.seconds - 4, farAway.end - 4 * EVEN],
  ...theirLegs.map(({ end }, i) => [theirEnds[i], end] as const),
  [theirEnds[3] + 1, theirLegs[3].end + MINUTE],
]);

/** By the clock of somebody far away: seconds since they saw you start. */
export const theirs: FallStory = tell('theirs', 0, theirLegs, (second) => {
  if (second >= farAway.seconds) return later(second);
  const share = 1 - second / farAway.seconds;
  return farAway.end - EASE * ((1 + farAway.end / EASE) ** share - 1);
});
