import { type PathEvent, tellVisit } from '@/core/visitors/visit.ts';

export const atlas = tellVisit('atlas-3i', '3I/ATLAS', [
  {
    id: 'from-stars',
    name: 'From afar',
    text: 'By far the fastest of the three: 58 kilometres per second, even before the Sun pulls on it. It comes from the direction of Sagittarius, and may be much older than the Sun.',
    seconds: 9,
    dates: [
      [0, '1950-01-01'],
      [9, '2014-01-01'],
    ],
  },
  {
    id: 'early',
    name: 'Unnoticed',
    text: 'From 7 May to 2 June 2025 it is in the pictures of TESS, a space telescope that looks for planets of other stars. It is still further out than Jupiter, and nobody notices.',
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
    text: 'On 21 July the Hubble telescope sees a broad fan of dust on the side of the Sun: it leaves the warm side of the nucleus. Within weeks sunlight sweeps the dust back into a tail. The Webb telescope finds more than seven molecules of carbon dioxide for each one of water in its gas.',
    seconds: 15,
    dates: [
      [0, '2025-07-10'],
      [4, '2025-07-20'],
      [8, '2025-07-25'],
      [13, '2025-08-27'],
    ],
  },
  {
    id: 'plane',
    name: 'Against the traffic',
    text: 'Its path lies only 5 degrees off the plane in which the planets go around, but it goes the other way. This takes it past Mars, Venus and Jupiter, one after the other.',
    seconds: 11,
    dates: [
      [0, '2025-09-01'],
      [10, '2025-09-26'],
    ],
  },
  {
    id: 'mars',
    name: 'Past Mars',
    text: 'On 3 October 2025 it passes Mars at 29 million kilometres, nine times closer than it ever gets to the Earth. Around that day, craft at Mars turn their cameras up: the Trace Gas Orbiter of ESA and the Mars Reconnaissance Orbiter of NASA take pictures of it.',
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
    text: 'In November it comes out of the glare with a tail millions of kilometres long. The craft Juice, on its way to Jupiter, measures about 2,000 kilograms of water vapour leaving it every second. By the light and heat that Hubble and Webb saw, its nucleus is 2 to 3 kilometres wide and very dark.',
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
    text: 'On 19 December it is closest to the Earth, 269 million kilometres away. NASA alone has taken pictures of it with twelve of its craft and telescopes. The day before, a radio telescope at Green Bank listened for signals of technology and found none. It is a comet.',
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
    text: 'On 16 March 2026 it passes Jupiter at 54 million kilometres. That is just at the edge of its Hill sphere, the space in which the pull of Jupiter can beat that of the Sun. It bends the path, but only a little.',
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
    text: 'The Sun has bent its path by only 19 degrees. Astronomers could still measure where it is in October 2026. In December it is almost 15 times as far from the Sun as we are. It gets as far out as Neptune in March 2028, and flies on towards Gemini.',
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
    title: 'On pictures, unnoticed',
    text: 'The TESS telescope had it, 6.4 times as far from the Sun as the Earth. ATLAS itself probably had it in April already.',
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
