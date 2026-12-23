import { Mission } from '@/core/missions/Mission.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

const at = (utc: string): number => utcMsToTdb(Date.parse(`${utc}Z`));

/** TDB days since J2000. Horizons has no positions from before this. */
const PATH_START = 2450736.916666667 - 2451545;
/** The last radio signal left Saturn 83 minutes before it reached the Earth at 11:55:46 UTC. */
const LAST_SIGNAL = 6466.938622685185;
const later = (seconds: number): number => LAST_SIGNAL + seconds / 86_400;
/** Engineers expected that nothing is left of it 350 km above the level where the pressure is that of our air. */
const PATH_END = later(290);

/** Huygens on Titan. */
const LANDED = at('2005-01-14T11:38:11');

export const cassini = new Mission({
  id: 'cassini',
  name: 'Cassini',
  title: 'Cassini and Huygens',
  launch: at('1997-10-15T08:43:00'),
  end: PATH_END,
  craft: [
    {
      id: 'cassini',
      phases: [
        { from: PATH_START, look: 'cassini-huygens', name: 'Cassini with Huygens' },
        { from: at('2004-12-25T02:00:00'), look: 'cassini', name: 'Cassini' },
        { from: LAST_SIGNAL, look: 'cassini-breaking', name: 'Cassini' },
      ],
      // On Earth, the burn began at 02:36 UTC. The signal took 84 minutes.
      burns: [[at('2004-07-01T01:12:00'), at('2004-07-01T02:48:00')]],
    },
    {
      id: 'huygens',
      phases: [
        { from: at('2004-12-25T02:00:00'), look: 'huygens', name: 'Huygens' },
        { from: at('2005-01-14T09:10:23'), look: 'huygens-parachute', name: 'Huygens' },
        { from: LANDED, look: 'huygens-landed', name: 'Huygens' },
      ],
      burns: [],
      rest: { on: 'titan', of: 'huygens', at: LANDED - 1e-6, from: LANDED, to: LANDED + 0.05 },
    },
  ],
  stages: [
    {
      id: 'launch',
      name: 'Launch',
      start: PATH_START,
      seconds: 9,
      beats: [
        [2.5, at('1997-10-15T10:50:00')],
        [5, at('1997-10-15T15:00:00')],
      ],
      craft: 'cassini',
      center: 'earth',
      text: 'A Titan IV rocket launches Cassini from Cape Canaveral at 08:43 UTC on 15 October 1997, with the lander Huygens on its side. On the way, Venus, the Earth and Jupiter will bend its path and give it speed.',
    },
    {
      id: 'inwards',
      name: 'To Venus',
      start: at('1997-10-18T00:00:00'),
      seconds: 7,
      craft: 'cassini',
      center: 'sun',
      text: 'The way to Saturn begins towards the Sun. While it is close, the large dish of the antenna keeps the heat off the instruments.',
    },
    {
      id: 'venus',
      name: 'Venus',
      start: at('1998-04-26T10:45:00'),
      seconds: 14,
      beats: [
        [4, at('1998-04-26T13:22:00')],
        [10, at('1998-04-26T14:07:00')],
      ],
      craft: 'cassini',
      center: 'venus',
      text: 'On 26 April 1998 Cassini swings past Venus, less than 300 km above it. The pull of the planet, which moves around the Sun itself, leaves it with a faster path.',
    },
    {
      id: 'second-lap',
      name: 'Second lap',
      start: at('1998-04-26T17:00:00'),
      seconds: 9,
      craft: 'cassini',
      center: 'sun',
      text: 'On 3 December 1998 a long burn of the main engine sets it up for Venus once more. It passes the planet on 24 June 1999, 623 km up, and is already on the way to the Earth.',
    },
    {
      id: 'earth',
      name: 'Earth',
      start: at('1999-08-18T00:30:00'),
      seconds: 14,
      beats: [
        [4, at('1999-08-18T03:09:00')],
        [10, at('1999-08-18T03:47:00')],
      ],
      craft: 'cassini',
      center: 'earth',
      text: 'After 22 months Cassini is back. On 18 August 1999 it passes 1,171 km above the Earth, which bends its path towards the outer solar system.',
    },
    {
      id: 'outwards',
      name: 'Way out',
      start: at('1999-08-18T06:30:00'),
      seconds: 8,
      craft: 'cassini',
      center: 'sun',
      text: 'Cassini is now fast enough to leave the inner planets behind. It crosses the asteroid belt on the way to Jupiter.',
    },
    {
      id: 'jupiter',
      name: 'Jupiter',
      start: at('2000-12-22T00:00:00'),
      seconds: 9,
      craft: 'cassini',
      center: 'jupiter',
      text: 'On 30 December 2000 Cassini passes Jupiter at 9.7 million km, and takes some 26,000 pictures in six months. Together with Galileo it measures the edge of Jupiter’s magnetic bubble from two places at once.',
    },
    {
      id: 'to-saturn',
      name: 'To Saturn',
      start: at('2001-01-08T00:00:00'),
      seconds: 8,
      craft: 'cassini',
      center: 'sun',
      text: 'Jupiter has sent it on to Saturn, three and a half years away. Shortly before the end of the trip, on 11 June 2004, Cassini passes the small moon Phoebe at about 2,070 km.',
    },
    {
      id: 'arrival',
      name: 'Into orbit',
      start: at('2004-06-30T21:00:00'),
      seconds: 18,
      beats: [[14, at('2004-07-01T03:20:00')]],
      craft: 'cassini',
      center: 'saturn',
      text: 'On 1 July 2004 Cassini crosses the gap between the F and G rings, with its antenna as a shield. Its engine then burns for about 96 minutes against the flight, within 20,000 km of the clouds, and Saturn holds it.',
    },
    {
      id: 'first-loops',
      name: 'First loops',
      start: at('2004-07-01T06:00:00'),
      seconds: 9,
      craft: 'cassini',
      center: 'saturn',
      text: 'The first loop is the widest: on 27 August 2004 Cassini is about 9 million km from Saturn. On 26 October it flies past Titan at close range for the first time, about 1,200 km up.',
    },
    {
      id: 'release',
      name: 'Huygens leaves',
      start: at('2004-12-25T01:50:00'),
      seconds: 10,
      beats: [[4, at('2004-12-25T01:59:52')]],
      craft: 'cassini',
      center: 'saturn',
      text: 'On 25 December 2004 at 02:00 UTC springs push Huygens away from Cassini, at about 0.35 m/s. It turns 7.5 times a minute, which keeps its heat shield pointing the right way.',
    },
    {
      id: 'coast',
      name: 'Free fall',
      start: at('2004-12-25T02:05:00'),
      seconds: 7,
      craft: 'huygens',
      center: 'saturn',
      text: 'For 20 days Huygens falls towards Titan and sleeps. A timer wakes it up about 5 hours before it gets there.',
    },
    {
      id: 'titan',
      name: 'Down to Titan',
      start: at('2005-01-14T08:50:00'),
      seconds: 29,
      beats: [
        [4, at('2005-01-14T09:06:30')],
        [8.5, at('2005-01-14T09:10:50')],
        [11, at('2005-01-14T09:26:00')],
        // About 30 km up, from where the ground can be seen.
        [14, at('2005-01-14T10:20:00')],
        [24, LANDED],
      ],
      craft: 'huygens',
      center: 'titan',
      text: 'On 14 January 2005 the air brakes Huygens, and a parachute opens about 155 km up. After 2 hours and 28 minutes it lands at about 5 m/s: the first landing on a world in the outer solar system.',
    },
    {
      id: 'tour',
      name: 'The tour',
      start: at('2005-01-14T11:46:00'),
      seconds: 17,
      beats: [[8, at('2005-08-20T00:00:00')]],
      craft: 'cassini',
      center: 'saturn',
      text: 'Every pass of Titan bends the path into another loop. In all, NASA counts 294 orbits around Saturn, 162 planned passes of its moons and 360 burns of the engines.',
    },
    {
      id: 'enceladus',
      name: 'Enceladus',
      start: at('2009-11-21T00:40:00'),
      seconds: 15,
      beats: [
        [4.5, at('2009-11-21T01:56:00')],
        [11, at('2009-11-21T02:24:00')],
      ],
      craft: 'cassini',
      center: 'enceladus',
      text: 'On 21 November 2009 Cassini passes about 1,600 km above Enceladus, where jets of ice burst from cracks near the south pole. In one mosaic from this pass, scientists count more than 30 of them.',
    },
    {
      id: 'late-tour',
      name: 'More loops',
      start: at('2009-11-21T04:40:00'),
      seconds: 10,
      craft: 'cassini',
      center: 'saturn',
      text: 'Cassini goes on until it has taken 453,048 pictures, sent home 635 GB of data, and found six moons that now have names.',
    },
    {
      id: 'first-dive',
      name: 'Inside the rings',
      start: at('2017-04-26T07:40:00'),
      seconds: 15,
      beats: [
        [4.5, at('2017-04-26T08:46:00')],
        [11.5, at('2017-04-26T09:14:00')],
      ],
      craft: 'cassini',
      center: 'saturn',
      text: 'On 26 April 2017 Cassini is the first craft that flies between Saturn and its rings, 3,000 km above the clouds and at 124,000 km/h. The dish goes first, as a shield against dust from the rings.',
    },
    {
      id: 'finale',
      name: 'Grand Finale',
      start: at('2017-04-26T10:40:00'),
      seconds: 14,
      beats: [[6, at('2017-05-09T00:00:00')]],
      craft: 'cassini',
      center: 'saturn',
      text: 'A last push from Titan has changed the path. In less than five months Cassini dives 22 times through the gap of about 2,000 km between Saturn and its rings.',
    },
    {
      id: 'end',
      name: 'The end',
      start: at('2017-09-15T07:30:00'),
      seconds: 27,
      beats: [
        [6, later(-1500)],
        [10, later(-120)],
        [12.5, LAST_SIGNAL],
        [15, later(104)],
        [18.5, later(143)],
        [22, later(206)],
        [25, later(256)],
      ],
      craft: 'cassini',
      center: 'saturn',
      text: 'On 15 September 2017 Cassini falls into Saturn on purpose, so that it can never bring life from Earth to its moons. Nobody saw what came after the last signal: here it tumbles, breaks up and burns as engineers predicted.',
    },
  ],
  marks: [
    { tdb: at('1997-10-18T00:00:00'), label: 'Launch, 1997' },
    { tdb: at('1998-04-26T13:45:00'), label: 'Venus, 1998' },
    { tdb: at('1998-12-03T00:00:00'), label: 'Long burn, 1998' },
    { tdb: at('1999-06-24T20:30:00'), label: 'Venus, 1999' },
    { tdb: at('1999-08-18T03:28:00'), label: 'Earth, 1999' },
    { tdb: at('2000-12-30T10:05:00'), label: 'Jupiter, 2000' },
    { tdb: at('2004-06-30T00:00:00'), label: 'Saturn, 2004' },
  ],
});
