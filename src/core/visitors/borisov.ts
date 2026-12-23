import { type PathEvent, tellVisit } from '@/core/visitors/visit.ts';

export const borisov = tellVisit('borisov', 'Borisov', [
  {
    id: 'from-stars',
    name: 'From afar',
    text: 'The second visitor comes from the direction of Cassiopeia, at 32 kilometres per second. It is a comet: a small lump of ice and dust, much like the comets of the Sun.',
    seconds: 8,
    dates: [
      [0, '1950-01-01'],
      [8, '2004-01-01'],
    ],
  },
  {
    id: 'awake',
    name: 'Awake already',
    text: 'In December 2018, further out than Jupiter, it already gives off dust. The Zwicky Transient Facility in California takes its picture, but nobody notices until it has been found.',
    seconds: 10,
    dates: [
      [4, '2017-01-01'],
      [7, '2018-12-13'],
    ],
  },
  {
    id: 'found',
    name: 'Found by an amateur',
    text: 'On 30 August 2019 Gennadiy Borisov, in Crimea, takes pictures of the sky with a telescope of 65 centimetres that he built himself. At the very edge of one is a blurry dot. It does not go around the Sun, and it gets his name.',
    seconds: 11,
    sights: [{ body: 'earth', text: 'Borisov sees it', seen: true, from: 4.4, to: 11 }],
    dates: [
      [0, '2019-07-20'],
      [5, '2019-08-30T01:00'],
    ],
  },
  {
    id: 'comet',
    name: 'A comet like ours',
    text: 'Unlike ’Oumuamua it has a haze of gas and dust around it, and a tail. The nucleus in the haze is at most a kilometre wide. It gives off far more carbon monoxide than most comets of the Sun, so it may have been born somewhere very cold.',
    seconds: 17,
    dates: [
      [0, '2019-09-28'],
      [5, '2019-10-24'],
      [16, '2019-10-30'],
    ],
  },
  {
    id: 'sun',
    name: 'Closest to the Sun',
    text: 'On 8 December 2019 it passes the Sun at twice the distance of the Earth, outside the orbit of Mars, at 44 kilometres per second. Around then it loses about 30 litres of water every second. On 28 December it is closest to the Earth, 290 million kilometres away.',
    seconds: 13,
    sights: [{ body: 'earth', text: 'From the Earth', seen: false, from: 7, to: 13 }],
    dates: [
      [0, '2019-11-16'],
      [5, '2019-12-08T13:00'],
      [10, '2019-12-28T04:00'],
    ],
  },
  {
    id: 'outburst',
    name: 'An outburst',
    text: 'Early in March 2020 it flares up twice within days. Three weeks later the Hubble telescope sees a second bright spot next to the nucleus: probably boulders that came off and broke up into a cloud. Four days later it is gone.',
    seconds: 13,
    dates: [
      [0, '2020-02-28'],
      [3, '2020-03-06'],
      [7, '2020-03-28'],
      [11.5, '2020-04-02'],
    ],
  },
  {
    id: 'away',
    name: 'Away for good',
    text: 'The Sun has bent its path by 35 degrees. It leaves below the plane of the planets, towards the southern constellation Telescopium. In December 2026 it is 50 times as far from the Sun as we are.',
    seconds: 17,
    dates: [
      [5, '2024-01-28'],
      [9, '2026-12-23'],
      [17, '2100-01-01'],
    ],
  },
]);

export const borisovEvents: readonly PathEvent[] = [
  {
    id: 'early',
    date: '2018-12-13',
    mark: 'First picture, 13 Dec 2018',
    title: 'On a picture, unnoticed',
    text: 'The Zwicky Transient Facility in California had it, almost 8 times as far from the Sun as the Earth.',
  },
  {
    id: 'found',
    date: '2019-08-30',
    mark: 'Found, 30 Aug 2019',
    title: 'Found',
    text: 'By Gennadiy Borisov, with a telescope that he built himself.',
  },
  {
    id: 'sun',
    date: '2019-12-08T13:16',
    mark: 'Closest to the Sun, 8 Dec 2019',
    title: 'Closest to the Sun',
    text: 'At 2.007 times the distance of the Earth, at 43.9 km/s.',
  },
  {
    id: 'earth',
    date: '2019-12-28T04:07',
    mark: 'Closest to the Earth, 28 Dec',
    title: 'Closest to the Earth',
    text: '290 million kilometres away.',
  },
  {
    id: 'second-spot',
    date: '2020-03-30',
    mark: 'Second bright spot, 30 Mar 2020',
    title: 'A second bright spot',
    text: 'The Hubble telescope sees two, 230 kilometres apart. Probably boulders came off and broke up.',
  },
];
