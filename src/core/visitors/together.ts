import { tellVisit } from '@/core/visitors/visit.ts';

/** All known visitors, one after the other. */
export const together = tellVisit('together', 'All three', [
  {
    id: 'before',
    name: 'Before 2017',
    text: 'Every planet, moon, asteroid and comet that people had ever seen belonged to the Sun. Then, within eight years, three things came by from other stars.',
    seconds: 7,
    dates: [
      [0, '2016-06-01'],
      [7, '2017-07-01'],
    ],
  },
  {
    id: 'oumuamua',
    name: '’Oumuamua',
    text: 'The first one is found in October 2017, when it has already passed the Sun and the Earth. It is small, without a tail, and its light flickers as it tumbles.',
    seconds: 11,
    dates: [
      [4, '2017-09-12'],
      [8, '2017-11-15'],
    ],
  },
  {
    id: 'borisov',
    name: 'Borisov',
    text: 'The second one is found in August 2019 by an amateur, before it passes the Sun. It is a comet with a tail, much like those of the Sun.',
    seconds: 11,
    dates: [
      [0, '2018-08-01'],
      [5, '2019-11-10'],
      [9, '2020-04-01'],
    ],
  },
  {
    id: 'atlas-3i',
    name: '3I/ATLAS',
    text: 'The third one is found in July 2025. It is by far the fastest, and may be the oldest. More than 15 spacecraft look at it.',
    seconds: 12,
    dates: [
      [0, '2024-10-01'],
      [6, '2025-10-20'],
      [10, '2026-03-16'],
    ],
  },
  {
    id: 'today',
    name: 'Where they are now',
    text: 'All three are on their way out, each in its own direction, and none will come back. No fourth one is known, as of December 2026. But astronomers estimate that about 10,000 things like ’Oumuamua are closer to the Sun than Neptune at any moment, too small to see.',
    seconds: 11,
    dates: [
      [2, '2026-12-23'],
      [11, '2040-01-01'],
    ],
  },
]);
