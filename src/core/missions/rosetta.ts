import { passes } from '@/core/missions/asteroids.ts';
import { Mission } from '@/core/missions/Mission.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

const at = (utc: string): number => utcMsToTdb(Date.parse(`${utc}Z`));

/** TDB days since J2000. Horizons has no positions from before the last push of the rocket. */
const PATH_START = 2453066.895833333 - 2451545;
/** The impact, as seen on the comet. */
const PATH_END = 6116.944883;

/** Philae, after its last touchdown. */
const STOPPED = at('2014-11-12T17:31:17');

export const rosetta = new Mission({
  id: 'rosetta',
  name: 'Rosetta',
  title: 'Rosetta and Philae',
  launch: at('2004-03-02T07:17:00'),
  end: PATH_END,
  craft: [
    {
      id: 'rosetta',
      phases: [
        { from: PATH_START, look: 'rosetta-philae', name: 'Rosetta with Philae' },
        { from: at('2014-11-12T08:35:00'), look: 'rosetta', name: 'Rosetta' },
      ],
      burns: [],
    },
    {
      id: 'philae',
      phases: [{ from: at('2014-11-12T08:35:00'), look: 'philae', name: 'Philae' }],
      burns: [],
      rest: {
        ...{ on: 'churyumov-gerasimenko', of: 'philae', at: STOPPED - 1e-6 },
        ...{ from: STOPPED, to: at('2014-11-12T18:30:00'), shade: 0.3 },
      },
      // The measured shape is coarser than the hills that it bounced off.
      lowers: [
        [at('2014-11-12T15:00:00'), 0],
        [at('2014-11-12T15:34:05'), 0.0166],
        [at('2014-11-12T16:20:00'), 0],
        [at('2014-11-12T17:25:26'), 0.0196],
        [STOPPED, 0],
      ],
    },
    {
      id: 'abydos',
      phases: [{ from: at('2014-11-12T17:20:00'), look: 'abydos', name: 'Rocks' }],
      burns: [],
      rest: {
        ...{ on: 'churyumov-gerasimenko', of: 'philae', at: STOPPED - 1e-6 },
        ...{ from: at('2014-11-12T17:20:00'), to: at('2014-11-12T18:30:00') },
      },
    },
    {
      id: 'sais',
      phases: [{ from: PATH_END - 0.02, look: 'sais', name: 'Rocks' }],
      burns: [],
      rest: {
        ...{ on: 'churyumov-gerasimenko', of: 'rosetta', at: PATH_END - 1e-6 },
        ...{ from: PATH_END - 0.02, to: Infinity },
      },
    },
    {
      id: 'steins',
      phases: [{ from: at('2008-09-05T12:39:00'), look: 'steins', name: 'Šteins' }],
      burns: [],
      passes: passes.steins,
    },
    {
      id: 'lutetia',
      phases: [{ from: at('2010-07-10T09:45:00'), look: 'lutetia', name: 'Lutetia' }],
      burns: [],
      passes: passes.lutetia,
    },
  ],
  stages: [
    {
      id: 'launch',
      name: 'Launch',
      start: PATH_START,
      seconds: 9,
      beats: [
        [2.5, at('2004-03-02T10:20:00')],
        [5, at('2004-03-02T14:30:00')],
      ],
      craft: 'rosetta',
      center: 'earth',
      text: 'An Ariane 5 launches Rosetta from French Guiana at 07:17 UTC on 2 March 2004, with the lander Philae on board. Three passes of the Earth and one of Mars will widen its path until it reaches a comet.',
    },
    {
      id: 'first-lap',
      name: 'First lap',
      start: at('2004-03-05T00:00:00'),
      seconds: 9,
      craft: 'rosetta',
      center: 'sun',
      text: 'Rosetta first goes once around the Sun, close to the path of the Earth, and meets the Earth again on 4 March 2005. That sends it to Mars.',
    },
    {
      id: 'mars',
      name: 'Mars',
      start: at('2007-02-24T23:00:00'),
      seconds: 15,
      beats: [
        [4.5, at('2007-02-25T01:27:00')],
        [10.5, at('2007-02-25T02:01:00')],
      ],
      craft: 'rosetta',
      center: 'mars',
      text: 'On 25 February 2007 Rosetta passes only about 250 km above Mars. The shadow of the planet leaves its solar panels without light for 15 minutes, on batteries that were not designed for this.',
    },
    {
      id: 'second-lap',
      name: 'Back to Earth',
      start: at('2007-02-25T05:00:00'),
      seconds: 8,
      craft: 'rosetta',
      center: 'sun',
      text: 'Mars has slowed Rosetta down, which puts it on course for the Earth again. It passes on 13 November 2007 and leaves on a wider path.',
    },
    {
      id: 'steins',
      name: 'Šteins',
      start: at('2008-09-05T18:22:00'),
      seconds: 13,
      beats: [
        [2.5, at('2008-09-05T18:33:50')],
        [6, at('2008-09-05T18:37:15')],
        [11, at('2008-09-05T18:40:00')],
      ],
      craft: 'steins',
      center: 'sun',
      text: 'On 5 September 2008 Rosetta passes the asteroid Šteins at 803 km and 8.6 km/s. You look from the same side as its cameras, but from much closer. It is less than 7 km wide and cut like a diamond, with a crater of 2.1 km at its south pole.',
    },
    {
      id: 'asteroids',
      name: 'Past the Earth again',
      start: at('2008-09-05T18:46:00'),
      seconds: 8,
      craft: 'rosetta',
      center: 'sun',
      text: 'On 13 November 2009 Rosetta passes the Earth for the third and last time. That gives it the speed to get out to the comet, and the way there leads past a second asteroid.',
    },
    {
      id: 'lutetia',
      name: 'Lutetia',
      start: at('2010-07-10T14:50:00'),
      seconds: 15,
      beats: [
        [3, at('2010-07-10T15:36:00')],
        [7, at('2010-07-10T15:42:20')],
        [12, at('2010-07-10T15:48:00')],
      ],
      craft: 'lutetia',
      center: 'sun',
      text: 'On 10 July 2010 it passes Lutetia, 121 km long, at about 3,170 km and 15 km/s, and films it from pole to pole until only a thin crescent is left. The large crater Massilia is 61 km wide, half as wide as all of Lutetia.',
    },
    {
      id: 'asleep',
      name: 'Asleep',
      start: at('2010-07-10T15:58:00'),
      seconds: 9,
      craft: 'rosetta',
      center: 'sun',
      text: 'Up to almost 800 million km from the Sun, its panels give too little power. From 8 June 2011 to 20 January 2014 Rosetta sleeps, with only the main computer and some heaters left on.',
    },
    {
      id: 'approach',
      name: 'The approach',
      start: at('2014-01-21T00:00:00'),
      seconds: 9,
      craft: 'rosetta',
      center: 'sun',
      text: 'Awake again, Rosetta is 9 million km from comet 67P. A series of burns slows it from 775 m/s to 1 m/s relative to the comet, walking pace.',
    },
    {
      id: 'arrival',
      name: 'At the comet',
      start: at('2014-08-04T00:00:00'),
      seconds: 14,
      craft: 'rosetta',
      center: 'churyumov-gerasimenko',
      text: 'On 6 August 2014 it arrives, 100 km from the ground: the first spacecraft to meet up with a comet. It flies two triangles in front of it, and then goes into orbit, 30 km away and closer.',
    },
    {
      id: 'philae',
      name: 'Philae leaves',
      start: at('2014-11-12T07:50:00'),
      seconds: 10,
      beats: [[4, at('2014-11-12T08:34:50')]],
      craft: 'rosetta',
      center: 'churyumov-gerasimenko',
      text: 'On 12 November 2014 at 08:35 UTC, Rosetta lets go of Philae about 22.5 km from the centre of the comet. The lander leaves at 0.19 m/s, and falls without propulsion or guidance.',
    },
    {
      id: 'landing',
      name: 'Philae lands',
      start: at('2014-11-12T08:44:00'),
      seconds: 20,
      beats: [
        [10, at('2014-11-12T15:28:00')],
        [13, at('2014-11-12T15:42:00')],
        [18.5, STOPPED],
      ],
      craft: 'philae',
      center: 'churyumov-gerasimenko',
      text: 'Seven hours later Philae touches the comet, the first landing on one. The harpoons that should hold it do not fire. It bounces, and comes to rest at the third touchdown, at 17:32.',
    },
    {
      id: 'perihelion',
      name: 'Nearest the Sun',
      start: at('2014-11-12T17:42:00'),
      seconds: 22,
      beats: [
        [8, at('2015-08-12T12:00:00')],
        [16, at('2015-08-14T06:00:00')],
      ],
      craft: 'rosetta',
      center: 'churyumov-gerasimenko',
      text: 'On 13 August 2015 the comet is closest to the Sun, 186 million km away. It loses up to 300 kg of water vapour and 1,000 kg of dust per second, so Rosetta stays about 330 km away that week.',
    },
    {
      id: 'late',
      name: 'Close again',
      start: at('2015-12-01T00:00:00'),
      seconds: 10,
      craft: 'rosetta',
      center: 'churyumov-gerasimenko',
      text: 'The comet calms down as it moves away from the Sun, and Rosetta can come close again. On 2 September 2016, from 2.7 km, its camera finds Philae, wedged into a dark crack.',
    },
    {
      id: 'end',
      name: 'The end',
      start: at('2016-09-29T20:50:00'),
      seconds: 21,
      // The last 1600 m, 270 m and 50 m.
      beats: [
        [10.5, PATH_END - 1800 / 86_400],
        [15, PATH_END - 300 / 86_400],
        [18.5, PATH_END - 60 / 86_400],
      ],
      craft: 'rosetta',
      center: 'churyumov-gerasimenko',
      text: 'Soon there will be little power so far from the Sun. From about 19 km up, Rosetta lets itself fall on to the comet. The signal ends on the ground, and the news reaches the Earth at 11:19 UTC on 30 September 2016.',
    },
  ],
  marks: [
    { tdb: at('2004-03-05T00:00:00'), label: 'Launch, 2004' },
    { tdb: at('2005-03-04T22:09:00'), label: 'Earth, 2005' },
    { tdb: at('2007-02-25T01:58:00'), label: 'Mars, 2007' },
    { tdb: at('2007-11-13T20:57:00'), label: 'Earth, 2007' },
    { tdb: at('2008-09-05T18:38:00'), label: 'Šteins, 2008' },
    { tdb: at('2009-11-13T07:45:00'), label: 'Earth, 2009' },
    { tdb: at('2010-07-10T15:45:00'), label: 'Lutetia, 2010' },
    { tdb: at('2011-06-08T14:00:00'), label: 'Falls asleep, 2011' },
    { tdb: at('2014-01-20T10:00:00'), label: 'Wakes up, 2014' },
    { tdb: at('2014-08-06T09:00:00'), label: 'Comet 67P, 2014' },
  ],
});
