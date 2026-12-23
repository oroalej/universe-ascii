import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { COUNTDOWN_SECONDS } from '@/core/missions/launchPad.ts';
import { HATCH_OPENS } from '@/core/missions/moonwalk.ts';
import { Mission } from '@/core/missions/Mission.ts';
import { RECOVERY } from '@/core/missions/recovery.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

const RANGE_ZERO = utcMsToTdb(Date.parse('1969-07-16T13:32:00Z'));

/** The date of a mission time, "hours:minutes:seconds" since 13:32:00 UTC on 16 July 1969. */
function at(elapsed: string): number {
  const seconds = elapsed.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return RANGE_ZERO + seconds / SECONDS_PER_DAY;
}

/** The replay begins with the start of the engines. */
const COUNTDOWN = RANGE_ZERO - COUNTDOWN_SECONDS / SECONDS_PER_DAY;
/** The rocket begins to move, and its path with it. */
const MOVES = at('0:00:00.64');
const DROGUES = at('195:12:06.9');
const MAINS = at('195:12:57');
const SPLASHDOWN = at('195:18:35');
/** The view waits for the capsule where it will come down. */
const AWAITED = SPLASHDOWN - RECOVERY.lead / SECONDS_PER_DAY;
const LIFTOFF = at('124:22:00.79');
/** Where Eagle stood. */
const LANDED = { on: 'moon', of: 'eagle', at: at('110:00:00') };

/** Times: NASA SP-4029, Apollo by the Numbers. */
export const apollo11 = new Mission({
  id: 'apollo-11',
  name: 'Apollo 11',
  title: 'Apollo 11',
  launch: RANGE_ZERO,
  end: at('196:01:00'),
  craft: [
    {
      id: 'apollo-11',
      phases: [
        { from: COUNTDOWN, look: 'saturn-v', name: 'Saturn V' },
        { from: at('0:02:42.3'), look: 'saturn-v-upper', name: 'Saturn V, second stage' },
        { from: at('0:03:17.9'), look: 'saturn-v-bare', name: 'Saturn V, second stage' },
        { from: at('0:09:09'), look: 'third-stage', name: 'Third stage with Apollo 11' },
        { from: at('3:15:23'), look: 'turnaround', name: 'Columbia turns around' },
        { from: at('3:24:03.7'), look: 'apollo-stack', name: 'Docked, still on the third stage' },
        { from: at('4:17:03'), look: 'apollo-docked', name: 'Columbia and Eagle' },
        { from: at('100:12:00'), look: 'columbia', name: 'Columbia' },
        { from: at('128:03:00'), look: 'apollo-reunited', name: 'Columbia and Eagle' },
        { from: at('130:09:31.2'), look: 'columbia', name: 'Columbia' },
        { from: at('194:49:12.7'), look: 'capsule', name: 'Columbia, the capsule' },
        { from: DROGUES, look: 'drogues', name: 'Columbia, the capsule' },
        { from: MAINS, look: 'parachutes', name: 'Columbia, the capsule' },
      ],
      burns: [
        [RANGE_ZERO - 6.4 / SECONDS_PER_DAY, at('0:02:41.63')],
        [at('0:02:44'), at('0:09:08.22')],
        [at('0:09:12.2'), at('0:11:39.33')],
        [at('2:44:16.2'), at('2:50:03.03')],
        [at('75:49:50.37'), at('75:55:47.9')],
        [at('80:11:36.75'), at('80:11:53.63')],
        [at('135:23:42.28'), at('135:26:13.69')],
      ],
      rest: { on: 'earth', of: 'apollo-11', at: MOVES, from: COUNTDOWN, to: MOVES, aloft: true },
      lowers: [
        [DROGUES, 0],
        [at('195:18:27'), 0.0296],
      ],
    },
    {
      id: 'columbia-afloat',
      phases: [{ from: AWAITED, look: 'afloat', name: 'Columbia' }],
      burns: [],
      rest: { on: 'earth', of: 'apollo-11', at: SPLASHDOWN, from: AWAITED, to: Infinity },
    },
    {
      id: 'eagle',
      phases: [
        { from: at('100:12:00'), look: 'eagle', name: 'Eagle' },
        { from: at(HATCH_OPENS), look: 'eagle-landed', name: 'Eagle' },
        { from: LIFTOFF, look: 'eagle-upper', name: 'Eagle, upper half' },
      ],
      burns: [
        [at('102:33:05.01'), at('102:45:39.9')],
        [LIFTOFF, at('124:29:15.67')],
      ],
      rest: { ...LANDED, from: at('102:45:39.9'), to: LIFTOFF },
      docks: { with: 'apollo-11', at: at('128:03:00'), over: 330, apart: 0.0055 },
    },
    {
      id: 'launch-tower',
      phases: [{ from: COUNTDOWN, look: 'launch-tower', name: 'Launch tower' }],
      burns: [[RANGE_ZERO - 6.2 / SECONDS_PER_DAY, at('0:00:09')]],
      rest: {
        on: 'earth',
        of: 'apollo-11',
        at: at('0:00:01'),
        from: COUNTDOWN,
        // The trail of smoke is laid out from here.
        to: at('0:03:20'),
      },
    },
    {
      id: 'eagle-base',
      phases: [{ from: LIFTOFF, look: 'eagle-base', name: 'Eagle, lower half' }],
      burns: [],
      rest: { ...LANDED, from: LIFTOFF, to: Infinity },
    },
    {
      // The rocks around it, for as long as Eagle is close.
      id: 'tranquility',
      phases: [{ from: at('102:41:00'), look: 'tranquility', name: 'Rocks' }],
      burns: [],
      rest: { ...LANDED, from: at('102:41:00'), to: at('124:25:00') },
    },
  ],
  stages: [
    {
      id: 'launch',
      name: 'Launch',
      start: RANGE_ZERO - 9.5 / SECONDS_PER_DAY,
      seconds: 42,
      beats: [
        [2, RANGE_ZERO - 6 / SECONDS_PER_DAY],
        [6.5, at('0:00:00.64')],
        [13, at('0:00:12')],
        [18, at('0:00:32')],
        [23, at('0:01:35')],
        [27, at('0:02:36')],
        [30.5, at('0:02:50')],
        [32, at('0:03:09')],
        [35, at('0:03:27')],
        [38.5, at('0:09:00')],
      ],
      craft: 'apollo-11',
      center: 'earth',
      text: 'Neil Armstrong, Michael Collins and Buzz Aldrin lift off from Cape Kennedy on 16 July 1969. The first stage of the Saturn V burns for 2 minutes 42 seconds, and the second one drops away after 9 minutes.',
    },
    {
      id: 'parking',
      name: 'Earth orbit',
      start: at('0:11:49.33'),
      seconds: 9,
      craft: 'apollo-11',
      center: 'earth',
      text: 'After 11 minutes and 49 seconds they are in orbit, about 185 km up. The third stage is still attached, and waits two and a half hours for its second burn.',
    },
    {
      id: 'departure',
      name: 'To the Moon',
      start: at('2:43:00'),
      seconds: 22,
      beats: [
        [1.5, at('2:44:16')],
        [7, at('2:50:03')],
        [9, at('3:14:50')],
        [15.5, at('3:24:30')],
        [18, at('4:16:50')],
        [20.5, at('4:19:00')],
      ],
      craft: 'apollo-11',
      center: 'earth',
      text: 'The third stage burns for 5 minutes and 47 seconds, and Apollo 11 leaves for the Moon. Then Columbia comes off, turns around and docks with the lander Eagle. Together they are pushed away from the stage.',
    },
    {
      id: 'outward',
      name: 'Three days out',
      start: at('4:50:00'),
      seconds: 12,
      craft: 'apollo-11',
      center: 'earth',
      text: 'A long climb with the engines off. The Earth pulls them back, so they get slower and slower until the Moon takes over. One burn of three seconds corrects the course.',
    },
    {
      id: 'arrival',
      name: 'Arrival',
      start: at('75:35:00'),
      seconds: 11,
      craft: 'apollo-11',
      center: 'moon',
      text: 'Behind the Moon, out of contact with the Earth, the engine burns against the flight for almost six minutes. That slows them down enough for the Moon to hold them.',
    },
    {
      id: 'orbits',
      name: 'Orbits',
      start: at('76:10:00'),
      seconds: 14,
      craft: 'apollo-11',
      center: 'moon',
      text: 'A second burn makes the orbit almost round, a little over 100 km up. On 20 July Armstrong and Aldrin undock in Eagle, and Collins stays in Columbia.',
    },
    {
      id: 'landing',
      name: 'The landing',
      start: at('102:33:00'),
      seconds: 40,
      beats: [
        [10, at('102:39:00')],
        [17, at('102:41:40')],
        [23, at('102:43:10')],
        [32, at('102:44:55')],
        [38, at('102:45:41')],
      ],
      craft: 'eagle',
      center: 'moon',
      text: 'Eagle brakes for twelve and a half minutes. Its computer raises alarms 1202 and 1201. Armstrong steers past a rugged crater with large boulders, and lands with about 45 seconds of firing time left.',
    },
    {
      id: 'surface',
      name: 'On the Moon',
      start: at('102:46:20'),
      seconds: 34,
      beats: [
        [2, at('109:16:00')],
        [5, at('109:24:15')],
        [9.5, at('109:44:00')],
        [14, at('110:03:20')],
        [17.5, at('110:12:00')],
        [20, at('110:22:00')],
        [23.5, at('110:52:00')],
        [27, at('111:05:00')],
        [31.5, at('111:39:13')],
      ],
      craft: 'eagle',
      center: 'moon',
      text: 'Armstrong takes the first step at 02:56 UTC on 21 July, and Aldrin follows. For two and a half hours they collect 21.55 kg of samples, and set up a TV camera, a flag, a seismometer and a mirror for lasers. Eagle stands here for 21 hours and 36 minutes.',
    },
    {
      id: 'ascent',
      name: 'Back to Columbia',
      start: at('124:21:55'),
      seconds: 26,
      beats: [
        [1.5, at('124:21:59')],
        [6, at('124:22:18')],
        [11, at('124:26:00')],
        [14.5, at('125:20:00')],
        [18, at('127:52:00')],
        [24, at('128:03:00')],
      ],
      craft: 'eagle',
      center: 'moon',
      text: 'The upper half of Eagle takes off, and the lower half stays behind. It enters a low orbit, catches up with Columbia from below, and docks 3 hours and 41 minutes after leaving the ground.',
    },
    {
      id: 'homeward',
      name: 'Homeward',
      start: at('128:10:00'),
      seconds: 13,
      craft: 'apollo-11',
      center: 'earth',
      text: 'Eagle is let go in orbit around the Moon. After 30 orbits, the engine of Columbia burns for two and a half minutes and sends all three home, with the samples.',
    },
    {
      id: 'splashdown',
      name: 'Splashdown',
      start: at('195:00:00'),
      seconds: 25,
      beats: [
        [4, at('195:03:05')],
        [12, at('195:10:30')],
        [15, DROGUES],
        [18, MAINS],
        [23, at('195:17:45')],
      ],
      craft: 'apollo-11',
      center: 'earth',
      text: 'Only the capsule comes back. It meets the air at 11 km/s, slows down behind its heat shield, and lands in the Pacific under parachutes on 24 July, 21 km from the ship USS Hornet.',
    },
    {
      id: 'recovery',
      name: 'Picked up',
      start: AWAITED,
      seconds: 32,
      beats: [
        [3.6, SPLASHDOWN],
        [6.4, at('195:18:45')],
        [8, at('195:20:00')],
        [11, at('195:25:50')],
        [14, at('195:26:40')],
        [17, at('195:29:00')],
        [20, at('195:34:00')],
        [24.5, at('195:53:00')],
        [28.5, at('195:58:00')],
      ],
      craft: 'columbia-afloat',
      center: 'earth',
      text: 'The capsule floats upside down for 7.6 minutes, until three air bags turn it over. At dawn swimmers put a collar around it. The crew climbs into a raft in suits that keep germs in, and a helicopter pulls them up.',
    },
  ],
  marks: [
    { tdb: at('26:45:00'), label: 'Course correction' },
    { tdb: at('75:50:00'), label: 'Into orbit around the Moon' },
    { tdb: at('135:24:00'), label: 'Burn for home' },
  ],
});
