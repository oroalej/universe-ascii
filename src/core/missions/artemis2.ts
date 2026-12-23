import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { Mission } from '@/core/missions/Mission.ts';
import { PICKED_UP } from '@/core/missions/pickedUp.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

const LIFTOFF = utcMsToTdb(Date.parse('2026-04-01T22:35:12Z'));

/** The date of a mission time, "hours:minutes:seconds" since the lift-off. */
function at(elapsed: string): number {
  const seconds = elapsed.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return LIFTOFF + seconds / SECONDS_PER_DAY;
}
/** In April 2026. */
const utc = (time: string): number => utcMsToTdb(Date.parse(`2026-04-${time}Z`));

/** The replay begins before the first engines start. */
const COUNTDOWN = LIFTOFF - 60 / SECONDS_PER_DAY;
const SEPARATION = at('3:24:15');
const DEPARTURE = at('4:52:00');
const TO_MOON = utc('02T23:49:00');
/** Orion lets go of its service module. */
const APART = utc('10T23:33:00');
const DROGUES = utc('11T00:04:00');
const MAINS = utc('11T00:05:00');
const SPLASHDOWN = utc('11T00:07:27');
const AWAITED = SPLASHDOWN - PICKED_UP.lead / SECONDS_PER_DAY;

/** From the middle of the upper stage to that of Orion while they are one, km. */
const JOINED = 0.0128;
/** Nose and stage are 30 feet apart, seen from its top and from its side. */
const NEAREST = { top: 0.0213, side: 0.0155 };

/**
 * Times: IAC-26-111000 for the climb, NASA's press kit and mission blogs for what came later, Horizons for the burns.
 * The Earth sets and rises, and the Sun is hidden, when the path says so: within a minute of what NASA published.
 */
export const artemis2 = new Mission({
  id: 'artemis-2',
  name: 'Artemis II',
  title: 'Artemis II',
  launch: LIFTOFF,
  end: at('219:19:00'),
  craft: [
    {
      id: 'artemis-2',
      phases: [
        { from: COUNTDOWN, look: 'sls', name: 'Space Launch System' },
        { from: at('0:02:07.5'), look: 'sls-core', name: 'Core stage with Orion' },
        { from: at('0:03:18'), look: 'sls-bare', name: 'Core stage with Orion' },
        { from: at('0:08:13'), look: 'icps-orion', name: 'Upper stage with Orion' },
        { from: SEPARATION, look: 'orion', name: 'Orion, called Integrity' },
        { from: APART, look: 'orion-capsule', name: 'Integrity, the capsule' },
        { from: utc('10T23:54:10'), look: 'orion-burnt', name: 'Integrity, the capsule' },
        { from: DROGUES, look: 'orion-drogues', name: 'Integrity, the capsule' },
        { from: MAINS, look: 'orion-mains', name: 'Integrity, the capsule' },
      ],
      burns: [
        [LIFTOFF - 6.6 / SECONDS_PER_DAY, at('0:08:01')],
        [at('0:49:00'), at('0:49:30')],
        [at('1:47:57'), at('2:05:22')],
        [DEPARTURE, at('4:52:20')],
        [TO_MOON, TO_MOON + 349 / SECONDS_PER_DAY],
      ],
      rest: {
        ...{ on: 'earth', of: 'artemis-2', at: LIFTOFF + 1e-9 },
        ...{ from: COUNTDOWN, to: LIFTOFF, aloft: true },
      },
    },
    {
      id: 'icps',
      phases: [{ from: SEPARATION, look: 'icps', name: 'Upper stage' }],
      burns: [],
      trails: {
        of: 'artemis-2',
        // 300 feet, 30 feet from its top, back, 30 feet from its side, and away. The times in between are estimated.
        gaps: [
          [SEPARATION, JOINED],
          [at('3:24:50'), 0.022],
          [at('3:29:00'), 0.1],
          [at('3:35:00'), 0.103],
          [at('3:52:00'), NEAREST.top],
          [at('3:57:00'), NEAREST.top],
          [at('4:06:00'), 0.06],
          [at('4:09:00'), 0.06],
          [at('4:22:00'), NEAREST.side],
          [at('4:27:00'), NEAREST.side],
          [at('4:35:00'), 0.07],
          [DEPARTURE, 0.08],
          [at('4:59:00'), 2.5],
        ],
      },
    },
    {
      id: 'integrity-afloat',
      phases: [{ from: AWAITED, look: 'orion-afloat', name: 'Integrity' }],
      burns: [],
      rest: {
        on: 'earth',
        of: 'artemis-2',
        at: SPLASHDOWN - 0.1 / SECONDS_PER_DAY,
        from: AWAITED,
        to: Infinity,
      },
    },
    {
      id: 'mobile-launcher',
      phases: [{ from: COUNTDOWN, look: 'mobile-launcher', name: 'Launch tower' }],
      burns: [[LIFTOFF - 6.4 / SECONDS_PER_DAY, at('0:00:07')]],
      rest: {
        ...{ on: 'earth', of: 'artemis-2', at: at('0:00:01') },
        ...{ from: COUNTDOWN, to: at('0:03:20') },
      },
    },
  ],
  stages: [
    {
      id: 'launch',
      name: 'Launch',
      start: LIFTOFF - 12 / SECONDS_PER_DAY,
      seconds: 40,
      beats: [
        [3, LIFTOFF - 6.6 / SECONDS_PER_DAY],
        [7.5, LIFTOFF],
        [13, at('0:00:09')],
        [17.5, at('0:00:27')],
        [22, at('0:01:15')],
        [25.5, at('0:02:04')],
        [29, at('0:02:17')],
        [31, at('0:03:13')],
        [34.5, at('0:03:27')],
        [37, at('0:08:05')],
      ],
      craft: 'artemis-2',
      center: 'earth',
      text: 'Reid Wiseman, Victor Glover, Christina Koch and Jeremy Hansen lift off on 1 April 2026, the first crew for the Moon since 1972. The two boosters drop away after 2 minutes, and the orange core stage after 8.',
    },
    {
      id: 'high-orbit',
      name: 'Around the Earth',
      start: at('0:19:30'),
      seconds: 21,
      beats: [
        [1, at('0:20:10')],
        [7, at('0:32:30')],
        [8.5, at('0:48:56')],
        [11, at('0:49:34')],
        [13, at('1:47:52')],
        [18, at('2:05:22')],
      ],
      craft: 'artemis-2',
      center: 'earth',
      text: 'Orion unfolds its four solar wings. The upper stage lifts the lowest point of the orbit out of the air, and then burns until the highest one is 70,000 km up, a fifth of the way to the Moon.',
    },
    {
      id: 'by-hand',
      name: 'Flown by hand',
      start: at('3:23:55'),
      seconds: 23,
      beats: [
        [1.5, SEPARATION],
        [4, at('3:29:00')],
        [6, at('3:35:00')],
        [10, at('3:53:00')],
        [14, at('4:08:00')],
        [18, at('4:24:00')],
        [21, at('4:40:00')],
      ],
      craft: 'artemis-2',
      center: 'earth',
      text: 'Orion lets go of the upper stage and turns around. For 70 minutes the crew flies it by hand, twice to within about 9 m of the stage: first its top, and then its side. It is a rehearsal for docking with a lander.',
    },
    {
      id: 'departure',
      name: 'To the Moon',
      start: TO_MOON - 240 / SECONDS_PER_DAY,
      seconds: 15,
      beats: [
        [2.5, TO_MOON],
        [10.5, TO_MOON + 349 / SECONDS_PER_DAY],
      ],
      craft: 'artemis-2',
      center: 'earth',
      text: 'After a day around the Earth, the engine of the European service module burns for almost six minutes at the lowest point of the orbit. From here Orion falls around the Moon and back, even without another burn.',
    },
    {
      id: 'outward',
      name: 'Four days out',
      start: utc('03T01:30:00'),
      seconds: 12,
      craft: 'artemis-2',
      center: 'earth',
      text: 'Orion climbs away from the Earth and gets slower and slower. Its aim is so good that two of the three course corrections are not needed.',
    },
    {
      id: 'far-side',
      name: 'Behind the Moon',
      start: utc('06T20:30:00'),
      seconds: 28,
      beats: [
        [8, utc('06T22:36:00')],
        [13, utc('06T22:44:00')],
        [17, utc('06T23:00:46')],
        [21, utc('06T23:19:30')],
        [25, utc('06T23:26:00')],
      ],
      craft: 'artemis-2',
      center: 'moon',
      text: 'The Earth sets behind the Moon at 22:41 UTC on 6 April, and radio contact ends for 40 minutes. They pass 6,545 km above the far side, and are 406,771 km from home: farther than anyone before them.',
    },
    {
      id: 'eclipse',
      name: 'Eclipse',
      start: utc('07T00:29:00'),
      seconds: 15,
      beats: [
        [4, utc('07T00:35:30')],
        [10.5, utc('07T01:28:00')],
      ],
      craft: 'artemis-2',
      center: 'moon',
      text: 'On the way out the Moon covers the Sun for almost an hour. The crew sees its corona, planets, and six short flashes where meteoroids hit the dark ground.',
    },
    {
      id: 'homeward',
      name: 'Homeward',
      start: utc('07T03:00:00'),
      seconds: 12,
      craft: 'artemis-2',
      center: 'earth',
      text: 'The Moon has bent their path back to the Earth. Three short burns, the longest of 15 seconds, aim them at the right place in the air, and at the sea off San Diego.',
    },
    {
      id: 'splashdown',
      name: 'Splashdown',
      start: utc('10T23:32:20'),
      seconds: 32,
      beats: [
        [4.2, utc('10T23:32:57')],
        [6.4, utc('10T23:33:20')],
        [8.5, utc('10T23:34:20')],
        [11, utc('10T23:53:10')],
        [17, utc('10T23:58:30')],
        [21.5, utc('11T00:02:10')],
        [24, DROGUES],
        [27.5, MAINS],
        [30.5, utc('11T00:06:40')],
      ],
      craft: 'artemis-2',
      center: 'earth',
      text: 'The service module is let go, and the capsule meets the air at 11 km/s. Its glow cuts off the radio for six minutes. Two parachutes open at 6.7 km, and three large ones at 1.8 km.',
    },
    {
      id: 'recovery',
      name: 'Picked up',
      start: AWAITED,
      seconds: 28,
      beats: [
        [3.6, SPLASHDOWN],
        [6.5, SPLASHDOWN + 12 / SECONDS_PER_DAY],
        [9, SPLASHDOWN + 170 / SECONDS_PER_DAY],
        [12, SPLASHDOWN + 2700 / SECONDS_PER_DAY],
        [16, SPLASHDOWN + 4640 / SECONDS_PER_DAY],
        [20.5, SPLASHDOWN + 5290 / SECONDS_PER_DAY],
        [25, SPLASHDOWN + 6240 / SECONDS_PER_DAY],
      ],
      craft: 'integrity-afloat',
      center: 'earth',
      text: 'Integrity floats upright off San Diego after 9 days, 1 hour and 32 minutes. Divers put a collar and a raft next to the hatch. All four climb out, and two helicopters bring them to the USS John P. Murtha.',
    },
  ],
  marks: [
    { tdb: TO_MOON, label: 'Burn for the Moon' },
    { tdb: utc('06T23:00:46'), label: 'Closest to the Moon' },
  ],
});
