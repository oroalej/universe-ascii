import { FINDINGS } from '@/core/apophis/scare.ts';
import { apophisStory, type ApophisStageId } from '@/core/apophis/story.ts';

/** What just happened, or what there is to know about what is in view. */
export interface ApophisStep {
  /** Second of the story from which on it is told. */
  seconds: number;
  title: string;
  text: string;
}

const HOUR = 1 / 24;

/** Seconds since the stage began, title and text. */
type Told = readonly [since: number, title: string, text: string];
/** For what happens at a certain time: hours from the closest approach. */
type Timed = readonly [at: { hours: number }, title: string, text: string];

const TOLD: Readonly<Record<ApophisStageId, readonly (Told | Timed)[]>> = {
  rock: [
    [
      0,
      '420 m, give or take 14',
      'Its size was measured in 2021, when it passed in front of four stars and hid each one for a moment.',
    ],
    [
      4.6,
      'Next to the Eiffel Tower',
      'The tower is 330 m high. The longest side of Apophis measures about 560 m in the best model of its shape.',
    ],
    [
      9,
      'Two turns at once',
      'Its short axis swings around once in 27.4 hours. In between, it rolls about that axis, once in 262 hours.',
    ],
  ],
  chase: [
    [
      0,
      'March 2028',
      'Both circle the Sun the same way around. Apophis needs 324 days for a lap, and we need 365.',
    ],
    [
      6,
      'Two crossings',
      'Seen from above, its path crosses ours twice. Nearly always, the Earth is somewhere else when it gets there.',
    ],
    [
      11.5,
      'Fast, but not towards us',
      'Both race around the Sun at almost 30 km/s, but side by side. Towards each other, they move at 5.8 km/s.',
    ],
  ],
  scare: FINDINGS.map(({ at, title, text }) => [at, title, text] as const),
  escort: [
    [
      0,
      'Ramses',
      'Short for Rapid Apophis Mission for Space Safety. It is to be launched between 24 April and 11 May 2028.',
    ],
    [
      5,
      'One picture a minute',
      'For three days it is to hover 5 km away, with the Sun always on the same side, and take a picture every minute.',
    ],
    [
      10,
      'Two small helpers',
      'It brings two CubeSats. Farinella is to look inside with radar. Don Quijote is to try to land and listen for quakes.',
    ],
  ],
  moon: [
    [0, '30 hours to go', 'Apophis is still 660,000 km away, 1.7 times as far as the Moon.'],
    [
      { hours: -17.15 },
      'Closer than the Moon',
      'It is of magnitude 7 now: too faint for the eye alone, but binoculars show it.',
    ],
    [
      { hours: -10.5 },
      'OSIRIS-APEX',
      'This probe of NASA brought rubble of Bennu to the Earth in 2023. It is to pass us 80 minutes after Apophis, so that our pull sends it after the asteroid.',
    ],
  ],
  night: [
    [
      0,
      'Night in Asia and Australia',
      'It stands high above Manila, Jakarta and Perth. Away from city lights, the eye alone can see it: magnitude 4.7.',
    ],
    [
      { hours: -4.6 },
      'Evening in Africa',
      'From Nairobi to Cape Town it is dark now, too. Like the stars, it moves from east to west, but faster and faster.',
    ],
    [
      { hours: -3.3 },
      'Dusk in Europe',
      'It comes into view above Rome, and an hour later above London. It gets brighter all the time.',
    ],
  ],
  ring: [
    [
      0,
      'Why there is a ring',
      'At this height, one lap takes as long as one turn of the Earth. So a satellite stays above one place, and dishes need not move.',
    ],
    [
      { hours: -1.55 },
      'Up through the plane',
      'At 20:12 UTC it crosses the plane of the equator, 53,100 km from the middle of the Earth. The ring is at 42,164 km.',
    ],
    [
      { hours: -0.76 },
      'Closer than TV satellites',
      'Until 22:30 UTC it stays closer than they are, but far above their ring. NASA expects no danger to any satellite.',
    ],
  ],
  closest: [
    [
      0,
      'Faster and faster',
      'The pull of the Earth has sped it up from 5.8 to 7.4 km/s. That would take it from Manila to Tokyo in 7 minutes.',
    ],
    [
      { hours: -0.17 },
      'Across the sky',
      'Seen from the ground, it moves by 42 degrees an hour. In one minute that is more than the width of the full Moon.',
    ],
    [
      { hours: 0 },
      '21:45:04 UTC',
      'The closest point: 38,011 km from the middle of the Earth. JPL knows that to about 3 km.',
    ],
    [
      { hours: 0.2 },
      'It fades',
      'From now on it shows us its night side. An hour after the closest point, it is almost 8 times fainter.',
    ],
  ],
  shaken: [
    [
      0,
      'A twist',
      'Its near end was pulled a little harder than its far end. Nearly all of the change happens within a few hours.',
    ],
    [
      4,
      'Its new spin',
      'In this computation one swing now takes 25.2 hours, and not 27.4, around an axis that points 9 degrees elsewhere.',
    ],
    [
      9,
      'Quakes?',
      'A study of 2024 expects weak ones, from about an hour before the closest point on. Don Quijote is to measure them.',
    ],
  ],
  bent: [
    [
      0,
      'Past the Moon',
      'On 14 April at 14:31 UTC the Moon is closest to Apophis, 96,000 km away.',
    ],
    [
      4.4,
      '27 degrees',
      'The arc shows how far the Earth has turned its way. Its speed far from us is the same as before, 5.8 km/s.',
    ],
    [
      9,
      'Further every day',
      'Each day, the real way leads another 240,000 km away from the one that it would have taken without us.',
    ],
  ],
  orbit: [
    [
      0,
      'Before',
      'An Aten asteroid crosses our orbit and has a year that is shorter than ours. That was Apophis, with 324 days.',
    ],
    [
      8,
      'After',
      'An Apollo asteroid crosses our orbit, too, but its year is longer. The new year of Apophis has 423 days.',
    ],
  ],
  after: [
    [
      0,
      'Seen from OSIRIS-APEX',
      'It is to study Apophis for 18 months. At the end it comes within a few metres of the ground and blows rubble away.',
    ],
    [
      8,
      'Its next visits',
      'It comes near us again in 2044, 2051 and 2116, but stays 12, 6 and 2.6 million km away.',
    ],
  ],
};

const { stages, stageStarts } = apophisStory;

export const apophisSteps: readonly ApophisStep[] = stages.flatMap(({ id }, i) =>
  TOLD[id].map(([at, title, text]) => {
    const seconds =
      typeof at === 'number' ? stageStarts[i] + at : apophisStory.secondsAt(at.hours * HOUR);
    return { seconds: Math.max(seconds, stageStarts[i]), title, text };
  }),
);

/** The latest one at some second of the story. */
export const apophisStepAt = (seconds: number): ApophisStep =>
  apophisSteps.findLast((step) => step.seconds <= seconds) ?? apophisSteps[0];
