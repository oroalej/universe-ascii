import { type PathEvent, tellVisit } from '@/core/visitors/visit.ts';

export const oumuamua = tellVisit('oumuamua', '’Oumuamua', [
  {
    id: 'from-stars',
    name: 'From afar',
    text: 'It comes from the direction of Vega, in Lyra, at 26 kilometres per second. That is too fast to belong to the Sun: the Sun can bend its path, but not hold it. Vega was somewhere else when it came through there. Nobody knows which star it left.',
    seconds: 9,
    dates: [
      [0, '1950-01-01'],
      [9, '1996-01-01'],
    ],
  },
  {
    id: 'fall',
    name: 'Falling in',
    text: 'It comes in steeply from above, far off the plane in which the planets go around. In November 2012 it is as close as Neptune, and in January 2017 as close as Jupiter. Nobody notices.',
    seconds: 10,
    dates: [
      [3, '2009-06-12'],
      [6, '2015-06-01'],
      [8, '2017-01-17'],
    ],
  },
  {
    id: 'sun',
    name: 'Around the Sun',
    text: 'On 9 September 2017 it passes the Sun inside the orbit of Mercury, at a quarter of the distance of the Earth. The pull of the Sun has made it more than three times as fast: 87 kilometres per second. It dives below the plane of the planets, and the Sun turns its path by 113 degrees.',
    seconds: 13,
    dates: [
      [0, '2017-07-20'],
      [4, '2017-08-30'],
      [8, '2017-09-10'],
    ],
  },
  {
    id: 'earth',
    name: 'Past the Earth',
    text: 'On its way out it passes the Earth on 14 October 2017, at 24 million kilometres: about 63 times as far as the Moon. Nobody knows about it yet. In September it was too close to the Sun in the sky.',
    seconds: 9,
    sights: [{ body: 'earth', text: 'From the Earth', seen: false, from: 3.5, to: 9 }],
    dates: [
      [0, '2017-09-25'],
      [6, '2017-10-14'],
    ],
  },
  {
    id: 'found',
    name: 'Found',
    text: 'On 19 October Robert Weryk finds it in the pictures of Pan-STARRS 1, a telescope in Hawaii that looks for asteroids. It is too fast for any orbit around the Sun. It gets a Hawaiian name, ’Oumuamua: a messenger from afar who arrives first.',
    seconds: 11,
    sights: [{ body: 'earth', text: 'Pan-STARRS 1 sees it', seen: true, from: 3.6, to: 11 }],
    dates: [
      [0, '2017-10-17T00:00'],
      [4, '2017-10-19T12:00'],
    ],
  },
  {
    id: 'flicker',
    name: 'A light that flickers',
    text: 'Every telescope sees only a dot, but the dot gets about ten times brighter and fainter within hours. So it is probably flat or long, and it tumbles. What fits best in a study of 2019 is a disc of about 115 by 111 by 19 metres. That is drawn here. Nobody has seen it.',
    seconds: 17,
    dates: [
      [0, '2017-10-25T00:00'],
      [4, '2017-10-25T12:00'],
      [15, '2017-10-26T22:00'],
    ],
  },
  {
    id: 'push',
    name: 'A push without a tail',
    text: 'Something pushes it away from the Sun, with less than a thousandth of the strength of gravity. Comets are pushed by the gas that they give off, but nobody sees any gas or dust here. What it was is still disputed. The ring marks where it would be without the push since the day when it was found.',
    seconds: 14,
    dates: [
      [2, '2017-10-30'],
      [12, '2017-12-28'],
    ],
  },
  {
    id: 'last',
    name: 'The last look',
    text: 'On 2 January 2018 the Hubble telescope sees it for the last time, almost three times as far from the Sun as we are. It was followed for 80 days. Since then it has been too faint for any telescope.',
    seconds: 9,
    sights: [{ body: 'earth', text: 'Hubble sees it', seen: true, from: 1.5, to: 6 }],
    dates: [
      [0, '2018-01-01'],
      [3, '2018-01-02T12:00'],
      [7, '2018-01-20'],
    ],
  },
  {
    id: 'away',
    name: 'Away for good',
    text: 'Gravity slows it down again, to the speed with which it came. In May 2018 it is as far out as Jupiter, in 2022 as Neptune. In December 2026 it is 56 times as far from the Sun as we are. It flies towards Pegasus, and it will not come back.',
    seconds: 19,
    dates: [
      [0, '2018-03-01'],
      [6, '2022-06-18'],
      [10, '2026-12-23'],
      [19, '2100-01-01'],
    ],
  },
]);

export const oumuamuaEvents: readonly PathEvent[] = [
  {
    id: 'sun',
    date: '2017-09-09T11:50',
    mark: 'Closest to the Sun, 9 Sep 2017',
    title: 'Closest to the Sun',
    text: 'At 0.256 times the distance of the Earth, at 87.3 km/s.',
  },
  {
    id: 'earth',
    date: '2017-10-14T17:48',
    mark: 'Closest to the Earth, 14 Oct',
    title: 'Closest to the Earth',
    text: '24.2 million kilometres away. Nobody had seen it yet.',
  },
  {
    id: 'found',
    date: '2017-10-19T10:00',
    mark: 'Found, 19 Oct',
    title: 'Found',
    text: 'By Robert Weryk, with Pan-STARRS 1 in Hawaii.',
  },
  {
    id: 'last',
    date: '2018-01-02',
    mark: 'Last seen, 2 Jan 2018',
    title: 'Last seen',
    text: 'By the Hubble telescope.',
  },
];
