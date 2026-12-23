import { type PathEvent, tellVisit } from '@/core/visitors/visit.ts';

export const atlas = tellVisit('atlas-3i', '3I/ATLAS', [
  {
    id: 'from-stars',
    name: 'From afar',
    text: 'The third visitor is by far the fastest: 58 kilometres per second, even before the Sun has pulled on it. It comes from the direction of Sagittarius. It may be much older than the Sun.',
    seconds: 8,
    dates: [
      [0, '1950-01-01'],
      [8, '2014-01-01'],
    ],
  },
  {
    id: 'early',
    name: 'Unnoticed',
    text: 'From 7 May 2025 on it is in the pictures of TESS, a space telescope that looks for planets of other stars. It is then still further out than Jupiter. Nobody notices until it has been found elsewhere.',
    seconds: 9,
    dates: [
      [4, '2024-04-23'],
      [7, '2025-05-07'],
    ],
  },
  {
    id: 'found',
    name: 'Found',
    text: 'On 1 July 2025 a telescope of ATLAS in Chile finds it, a little closer to the Sun than Jupiter. ATLAS looks for asteroids that could hit the Earth. One day later it is official: this is 3I, the third interstellar object.',
    seconds: 11,
    sights: [{ body: 'earth', text: 'ATLAS sees it', seen: true, from: 4, to: 11 }],
    dates: [
      [0, '2025-06-10'],
      [5, '2025-07-01T05:00'],
    ],
  },
  {
    id: 'wake',
    name: 'Dust sunward',
    text: 'On 21 July the Hubble telescope sees a drop of dust that points towards the Sun: grains leave its warm side. Within weeks sunlight sweeps them back into a tail. The Webb telescope finds more than seven times as much carbon dioxide as water in its gas.',
    seconds: 15,
    dates: [
      [0, '2025-07-10'],
      [4, '2025-07-21T17:00'],
      [13, '2025-08-27'],
    ],
  },
  {
    id: 'plane',
    name: 'Against the traffic',
    text: 'Its path lies only 5 degrees off the plane in which the planets go around, but it goes the other way. This takes it fairly close to Mars, Venus and Jupiter, one after the other.',
    seconds: 11,
    dates: [
      [0, '2025-09-01'],
      [10, '2025-09-26'],
    ],
  },
  {
    id: 'mars',
    name: 'Past Mars',
    text: 'On 3 October 2025 it passes Mars at 29 million kilometres, nine times closer than it ever gets to the Earth. Craft around Mars turn their cameras up: the Trace Gas Orbiter of ESA and the Mars Reconnaissance Orbiter of NASA take pictures of it.',
    seconds: 12,
    sights: [{ body: 'mars', text: 'From Mars', seen: true, from: 3.5, to: 12 }],
    dates: [
      [0, '2025-09-29'],
      [6, '2025-10-03T04:35'],
    ],
  },
  {
    id: 'sun',
    name: 'Behind the Sun',
    text: 'On 29 October 2025 it passes the Sun at 1.36 times the distance of the Earth, just inside the orbit of Mars, at 68 kilometres per second. A week earlier it was almost behind the Sun for us. Craft that watch the Sun see it get brighter very quickly.',
    seconds: 13,
    dates: [
      [0, '2025-10-12'],
      [6, '2025-10-29T11:33'],
    ],
  },
  {
    id: 'tail',
    name: 'Out of the glare',
    text: 'In November it comes out of the glare with a tail millions of kilometres long. The craft Juice sees it on its way to Jupiter: 2,000 kilograms of water vapour leave it every second. The nucleus in the haze is 2 to 3 kilometres wide and reflects only about 5 percent of the light.',
    seconds: 16,
    dates: [
      [0, '2025-11-04'],
      [5, '2025-11-10T00:00'],
      [14, '2025-11-11T12:00'],
    ],
  },
  {
    id: 'watched',
    name: 'Watched from all sides',
    text: 'On 19 December it is closest to the Earth, 269 million kilometres away. More than 15 spacecraft have looked at it by now. The day before, a radio telescope at Green Bank listened for signals and heard none. It is a comet.',
    seconds: 13,
    sights: [{ body: 'earth', text: 'From the Earth', seen: false, from: 7, to: 13 }],
    dates: [
      [1, '2025-11-24'],
      [9, '2025-12-19T05:50'],
    ],
  },
  {
    id: 'jupiter',
    name: 'Past Jupiter',
    text: 'On 16 March 2026 it passes Jupiter at 54 million kilometres. That is about as far out as Jupiter can hold on to moons. The planet bends its path, but only a little.',
    seconds: 12,
    sights: [{ body: 'jupiter', text: 'From Jupiter', seen: false, from: 4, to: 12 }],
    dates: [
      [0, '2026-02-10'],
      [7, '2026-03-16T12:20'],
    ],
  },
  {
    id: 'away',
    name: 'Away for good',
    text: 'The Sun has bent its path by only 19 degrees. Astronomers could still measure where it is in October 2026. In December it is about 15 times as far from the Sun as we are. It gets as far out as Neptune in March 2028, and flies on towards Gemini.',
    seconds: 16,
    dates: [
      [0, '2026-05-01'],
      [4, '2026-12-23'],
      [8, '2028-03-23'],
      [16, '2060-01-01'],
    ],
  },
]);

export const atlasEvents: readonly PathEvent[] = [
  {
    id: 'early',
    date: '2025-05-07',
    mark: 'On pictures of TESS, 7 May 2025',
    title: 'On a picture, unnoticed',
    text: 'The TESS telescope had it, 6.3 times as far from the Sun as the Earth.',
  },
  {
    id: 'found',
    date: '2025-07-01T05:00',
    mark: 'Found, 1 Jul 2025',
    title: 'Found',
    text: 'By the ATLAS telescope at Río Hurtado in Chile.',
  },
  {
    id: 'mars',
    date: '2025-10-03T04:36',
    mark: 'Past Mars, 3 Oct',
    title: 'Past Mars',
    text: '29 million kilometres away.',
  },
  {
    id: 'sun',
    date: '2025-10-29T11:33',
    mark: 'Closest to the Sun, 29 Oct 2025',
    title: 'Closest to the Sun',
    text: 'At 1.356 times the distance of the Earth, at 68.3 km/s.',
  },
  {
    id: 'earth',
    date: '2025-12-19T05:50',
    mark: 'Closest to the Earth, 19 Dec',
    title: 'Closest to the Earth',
    text: '269 million kilometres away.',
  },
  {
    id: 'jupiter',
    date: '2026-03-16T12:20',
    mark: 'Past Jupiter, 16 Mar 2026',
    title: 'Past Jupiter',
    text: '53.6 million kilometres away.',
  },
];
