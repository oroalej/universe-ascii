import {
  type CollisionStageText,
  HOUR,
  MINUTE,
  SECOND,
  tellCollision,
} from '@/core/collisions/story.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/**
 * NASA's DART, which hit the asteroid Dimorphos on purpose. Moments count in days from the impact, as it happened there:
 * 26 September 2022, 23:14:24.183 UTC (Daly et al. 2023, Dotto et al. 2024). It was seen on the Earth 38 seconds later.
 */
const EVENT = calendarToTdb(2022, 9, 26, 23, 14, 24.183);

const day = (...date: Parameters<typeof calendarToTdb>): number => calendarToTdb(...date) - EVENT;

/** DART leaves the last stage of its rocket at 07:17 UTC, about an hour after the launch. */
export const SEPARATION = day(2021, 11, 24, 7, 16, 43.8);
/** The solar arrays unrolled "almost two hours" after the first signal. How long it took is not published. */
export const UNROLLS = [SEPARATION + 1.8 * HOUR, SEPARATION + 2.15 * HOUR] as const;
/** LICIACube leaves DART: 11 September 2022, 23:14 UTC. */
export const CUBE_LEAVES = day(2022, 9, 11, 23, 14);
/** Closest pass of LICIACube: Dotto et al. 2024. */
export const CUBE_PASSES = 167 * SECOND;
/** Hera: launch on 7 October 2024, and pictures of the crater in November 2026. */
export const HERA = {
  leaves: day(2024, 10, 8),
  mars: day(2025, 3, 12, 12, 51),
  there: day(2026, 12, 1),
} as const;

const STAGES: readonly CollisionStageText[] = [
  {
    id: 'launch',
    name: 'Leaving the Earth',
    also: 'launch falcon 9 rosa solar arrays',
    text: 'On 24 November 2021 a Falcon 9 sends DART off from California. Its task is to find out whether a spacecraft can push an asteroid off its course. Almost two hours after it leaves the rocket, its solar arrays unroll like carpets, 8.5 metres long on each side of a box only 1.3 metres wide.',
    seconds: 15,
    clock: [
      [0, SEPARATION + 0.45 * HOUR],
      [5, UNROLLS[0]],
      [11, UNROLLS[1]],
      [13.5, SEPARATION + 3.2 * HOUR],
    ],
  },
  {
    id: 'way',
    name: 'Ten months on the way',
    also: 'cruise orbit didymos',
    text: 'DART stays close to the orbit of the Earth and waits for its target to come by. Didymos takes 770 days for one orbit around the Sun. In autumn 2022 it passes 10.7 million km from the Earth. It was no danger before the test, and is none after it.',
    seconds: 14,
    clock: [
      [0, SEPARATION + 0.6],
      [3.5, -285],
      [10, -34],
      [13.2, -18.02],
    ],
  },
  {
    id: 'pair',
    name: 'An asteroid with a moon',
    also: 'didymos dimorphos binary',
    text: 'Didymos is 730 metres wide and turns once in 2.3 hours. Its moon Dimorphos, 150 metres wide, takes 11 hours and 55 minutes for one orbit. That makes it a good target: telescopes can time the orbit, because the light of the pair dims when one hides the other.',
    seconds: 17,
    clock: [
      [3.5, -17.93],
      [15, -17.56],
    ],
  },
  {
    id: 'cube',
    name: 'A small camera',
    also: 'liciacube cubesat italy',
    text: 'Fifteen days before the impact DART lets go of LICIACube, an Italian spacecraft of 14 kg, as large as a shoebox. It falls back a little, so that it arrives three minutes later. DART will not be there any more to take a picture of what it did.',
    seconds: 13,
    clock: [
      [0.6, -17.52],
      [2.5, CUBE_LEAVES - 0.01],
      [3.2, CUBE_LEAVES - 20 * SECOND],
      [5, CUBE_LEAVES - 1 * SECOND],
      [11, CUBE_LEAVES + 9 * SECOND],
    ],
  },
  {
    id: 'alone',
    name: 'No hand on the wheel',
    also: 'smart nav autonomous draco',
    text: 'A signal to the Earth takes 38 seconds, so nobody can steer the last part by hand. Four hours before the impact the computer on board takes over. It sees one point of light. A second one appears next to it only 73 minutes before the end, and that one is the target.',
    seconds: 15,
    clock: [
      [1.5, -5 * HOUR],
      [4.5, -4 * HOUR],
      [9, -73 * MINUTE],
      [13, -46 * MINUTE],
    ],
  },
  {
    id: 'last-pictures',
    name: 'The last pictures',
    also: 'draco boulders final approach',
    text: 'As its telescope sees it: Didymos slides out of the picture, and the point next to it turns into a world of boulders that nobody has seen before. DART sends a picture every second. In the last whole one, taken 1.8 seconds before the end, one pixel covers 5.5 cm.',
    seconds: 17,
    clock: [
      [0, -9 * MINUTE],
      [3, -5 * MINUTE],
      [9, -60 * SECOND],
      [13, -12 * SECOND],
      [16, -1.8 * SECOND],
    ],
  },
  {
    id: 'impact',
    name: 'The impact',
    also: 'hit crash slow motion',
    text: 'DART comes in at 6.1 km each second, shown here in slow motion. Its solar arrays hit two boulders, Atabaque and Bodhran, just before the box strikes the ground between them. It brings as much energy as 2.6 tonnes of TNT. Part of the craft and of the rock turns into hot vapour.',
    seconds: 30,
    clock: [
      [0, -0.5 * SECOND],
      [2.5, -0.024 * SECOND],
      [5.2, -0.0026 * SECOND],
      [7.4, -0.00055 * SECOND],
      [10.2, 0],
      [11.2, 0.0004 * SECOND],
      [13, 0.002 * SECOND],
      [15.4, 0.012 * SECOND],
      [18, 0.08 * SECOND],
      [21, 0.5 * SECOND],
      [24.5, 2 * SECOND],
      [27.5, 4.5 * SECOND],
    ],
  },
  {
    id: 'cone',
    name: 'A cone of debris',
    also: 'ejecta liciacube flyby filaments',
    text: 'Dust and rubble shoot out in a wide cone, back towards where DART came from. That pushes the asteroid even more, as the exhaust pushes a rocket. LICIACube flies past at 58 km and sees bright streams, and boulders that leave with up to 50 metres per second.',
    seconds: 21,
    clock: [
      [0, 7 * SECOND],
      [3, 30 * SECOND],
      [7, 146 * SECOND],
      [14.4, 190 * SECOND],
      [19, 9 * MINUTE],
    ],
  },
  {
    id: 'tail',
    name: 'An asteroid with a tail',
    also: 'hubble dust tail',
    text: 'Hubble and telescopes on the Earth watch how sunlight pushes the finest dust away. After three hours a tail begins to form, and after two days it is more than 10,000 km long. The asteroid looks like a comet now. The tail can be seen for more than nine months.',
    seconds: 18,
    clock: [
      [0, 25 * MINUTE],
      [3, 2 * HOUR],
      [7, 10 * HOUR],
      [12, 2],
      [17, 9],
    ],
  },
  {
    id: 'orbit',
    name: 'A shorter orbit',
    also: '33 minutes period change',
    text: 'Then telescopes time the orbit again. It takes 11 hours and 22 minutes now, 33 minutes less than before. A change of 73 seconds would have been a success. For the first time people have changed the orbit of an asteroid on purpose.',
    seconds: 17,
    clock: [
      [0, 16],
      [4, 20.386],
      [15, 21.36],
    ],
  },
  {
    id: 'hera-way',
    name: 'Hera sets off',
    also: 'esa hera mars',
    text: 'What does Dimorphos look like now? To find out, ESA sends the spacecraft Hera. It leaves the Earth on 7 October 2024, flies past Mars in March 2025, and reaches the pair in November 2026.',
    seconds: 13,
    clock: [
      [0, 40],
      [3, HERA.leaves - 20],
      [7, HERA.mars],
      [11, HERA.there - 30],
      [13, HERA.there],
    ],
  },
  {
    id: 'hera',
    name: 'What Hera found',
    also: 'crater tumbling boulders 2026',
    text: 'The side that DART hit is flat now: a crater that takes up most of its width, with a long lump in the middle that nobody can explain yet. Dimorphos tumbles, and hundreds of boulders drift around the pair. How deep the crater is has not been published so far.',
    seconds: 20,
    clock: [
      [4, HERA.there + 0.02],
      [13.5, HERA.there + 0.2],
      [20, HERA.there + 0.33],
    ],
  },
];

export const dartStory = tellCollision(
  { id: 'dart', title: 'DART hits an asteroid', event: EVENT },
  STAGES,
);

/** Speed at which DART came in as seen from Dimorphos, km/s, ICRF: Cheng et al. 2023. */
export const DART_SPEED = [3.57399, -4.64106, -1.85622] as const;
