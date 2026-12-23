import { SECONDS_PER_DAY } from '@/core/constants.ts';
import { Mission } from '@/core/missions/Mission.ts';
import { BASE_PACE, LAUNCH, MOON_LANDING, STARSHIP } from '@/core/missions/starship.ts';
import { MOON_BASE } from '@/core/missions/moonBase.ts';
import { utcMsToTdb } from '@/core/time/index.ts';

/** In September 2028: an example, on which the Sun shines at the launch, at the landing and on every meeting in orbit. */
const utc = (time: string): number => utcMsToTdb(Date.parse(`2028-09-${time}Z`));
const later = (tdb: number, seconds: number): number => tdb + seconds / SECONDS_PER_DAY;

/** These come from tools/missions/starship.py, which prints them. */
const LIFTOFF = utc('04T14:28:52.178');
const CLIMBED = later(LIFTOFF, 488);
const CIRCLED = utc('04T15:20:48.1');
const TANKING = utc('04T21:04:57.5');
const RAISED = utc('05T07:12:54.1');
const DEPARTURE = utc('06T06:05:40.7');
const ARRIVAL = utc('10T21:11:51.3');
const LOWERED = utc('11T04:52:31.1');
const BRAKING = utc('11T05:50:00');
const TOUCHDOWN = utc('11T06:00:00');

/** Days by which a moment lies inside of its path, whose ends are rounded here. */
const INSIDE = 1e-7;
const COUNTDOWN = later(LIFTOFF, -LAUNCH.countdown);
export const STAGING = later(LIFTOFF, LAUNCH.staging) + INSIDE;
const LANDING_BURN = later(LIFTOFF, LAUNCH.landingBurn[0]);
const CAUGHT = later(LIFTOFF, LAUNCH.caught);
/** The pad is out of view from here on, with the next stage. */
const AWAY_FROM_PAD = utc('04T18:55:10');

/** The ships meet where the Sun lights them. How long the filling takes is not known. */
export const FIRST_FILL = {
  from: utc('04T18:55:00'),
  close: utc('04T19:02:30'),
  docked: utc('04T19:09:00'),
  off: utc('04T19:24:00'),
};
export const SECOND_FILL = {
  from: utc('05T04:50:00'),
  close: utc('05T05:09:00'),
  docked: utc('05T05:20:00'),
  off: utc('05T05:46:00'),
};
const ORION = {
  from: utc('06T03:00:00'),
  close: utc('06T03:26:00'),
  docked: utc('06T03:46:00'),
  off: utc('11T02:20:00'),
  apart: utc('11T02:40:00'),
  away: utc('11T03:40:00'),
};

/** From one middle to the other when two ships are docked back to back, km. */
const BACK_TO_BACK = 0.0104;
/** The same for Orion, nose to nose. */
const NOSE_TO_NOSE = STARSHIP.ship / 2000 + 0.0031;

/** Seconds of the base are counted from the landing. */
const base = (seconds: number): number => later(TOUCHDOWN, seconds);
const film = (from: number, to: number): number => (to - from) / BASE_PACE;

/**
 * A flight that SpaceX and NASA plan, and that nobody has flown. Its steps follow NASA's concept for Artemis IV of
 * October 2026 and SpaceX's own plans, its launch the times planned for Starship's 16th flight. The dates and the paths are
 * worked out for this example.
 */
export const starshipMoon = new Mission({
  id: 'starship-moon',
  name: 'Moon base',
  title: 'Starship to a Moon base',
  launch: LIFTOFF,
  end: base(MOON_BASE.end),
  planned: {
    asOf: 'December 2026',
    hoped: 'NASA aims at 2028 for its first landing with a crew since 1972.',
  },
  craft: [
    {
      id: 'moon-starship',
      phases: [
        { from: COUNTDOWN, look: 'moon-stack', name: 'Starship on Super Heavy' },
        { from: STAGING, look: 'moon-starship', name: 'Starship, the lander' },
        { from: BRAKING, look: 'moon-starship-landing', name: 'Starship, the lander' },
        { from: TOUCHDOWN, look: 'moon-starship-landed', name: 'Starship, the lander' },
      ],
      burns: [
        [later(LIFTOFF, LAUNCH.ignition), CLIMBED],
        [CIRCLED, later(CIRCLED, 12)],
        [TANKING, later(TANKING, 150)],
        [RAISED, later(RAISED, 60)],
        [DEPARTURE, later(DEPARTURE, 60)],
        [ARRIVAL, later(ARRIVAL, 95)],
        [LOWERED, later(LOWERED, 12)],
        [BRAKING, TOUCHDOWN],
      ],
      rest: [
        {
          ...{ on: 'earth', of: 'moon-starship', at: LIFTOFF + INSIDE },
          ...{ from: COUNTDOWN, to: LIFTOFF + INSIDE, aloft: true },
        },
        {
          ...{ on: 'moon', of: 'moon-starship', at: TOUCHDOWN - INSIDE },
          ...{ from: TOUCHDOWN, to: Infinity, aloft: true },
        },
      ],
    },
    {
      id: 'super-heavy',
      phases: [
        { from: STAGING, look: 'super-heavy', name: 'Super Heavy, the booster' },
        { from: LANDING_BURN, look: 'super-heavy-landing', name: 'Super Heavy, the booster' },
      ],
      burns: [
        [later(LIFTOFF, LAUNCH.boostback[0]), later(LIFTOFF, LAUNCH.boostback[1])],
        [LANDING_BURN, CAUGHT],
      ],
      rest: {
        ...{ on: 'earth', of: 'super-heavy', at: CAUGHT - INSIDE },
        ...{ from: CAUGHT, to: AWAY_FROM_PAD + INSIDE, aloft: true },
      },
    },
    {
      id: 'depot',
      phases: [{ from: FIRST_FILL.from, look: 'depot', name: 'Depot' }],
      burns: [],
      beside: {
        of: 'moon-starship',
        places: [
          [FIRST_FILL.from, [0.19, 0.05, 0.075]],
          [utc('04T18:59:30'), [0.03, 0.01, 0.055]],
          [FIRST_FILL.close, [0, 0, 0.034]],
          [FIRST_FILL.docked, [0, 0, BACK_TO_BACK]],
          [FIRST_FILL.off, [0, 0, BACK_TO_BACK]],
          [utc('04T19:29:00'), [-0.05, 0, 0.05]],
          [utc('04T19:55:00'), [-2, 0, 0.4]],
        ],
      },
    },
    {
      id: 'tanker',
      phases: [{ from: FIRST_FILL.from, look: 'tanker', name: 'Tanker' }],
      burns: [],
      beside: {
        of: 'depot',
        places: [
          [FIRST_FILL.from, [0, 0, -BACK_TO_BACK]],
          [utc('04T18:55:40'), [0, 0, -BACK_TO_BACK]],
          [utc('04T18:57:40'), [0.03, 0.012, -0.045]],
          [utc('04T19:02:00'), [0.24, 0.05, -0.1]],
          [utc('04T19:29:00'), [3, 0.3, -0.6]],
        ],
      },
    },
    {
      id: 'depot-again',
      phases: [{ from: SECOND_FILL.from, look: 'depot', name: 'Depot, filled again' }],
      burns: [],
      beside: {
        of: 'moon-starship',
        places: [
          [SECOND_FILL.from, [-0.42, 0.08, 0.16]],
          [SECOND_FILL.close, [0, 0, 0.036]],
          [SECOND_FILL.docked, [0, 0, BACK_TO_BACK]],
          [SECOND_FILL.off, [0, 0, BACK_TO_BACK]],
          [utc('05T05:55:00'), [0.03, 0, 0.07]],
          [utc('05T06:40:00'), [3, 0, 1]],
        ],
      },
    },
    {
      id: 'orion',
      phases: [{ from: ORION.from, look: 'orion', name: 'Orion, with the crew' }],
      burns: [],
      beside: {
        of: 'moon-starship',
        docked: [ORION.close, ORION.docked, ORION.off, ORION.apart],
        places: [
          [ORION.from, [0.32, -0.05, 0.04]],
          [utc('06T03:18:00'), [0.08, 0, 0]],
          [ORION.close, [0.052, 0, 0]],
          [ORION.docked, [NOSE_TO_NOSE, 0, 0]],
          [ORION.off, [NOSE_TO_NOSE, 0, 0]],
          [ORION.apart, [0.06, 0, 0]],
          [ORION.away, [0.3, 0, 0.12]],
          [LOWERED, [4, 0, 1]],
        ],
      },
    },
    {
      id: 'moon-base',
      phases: [{ from: BRAKING, since: TOUCHDOWN, look: 'moon-base', name: 'Moon base' }],
      // Of the ships that land in it.
      burns: [[base(MOON_BASE.outpost), base(MOON_BASE.end)]],
      rest: {
        on: 'moon',
        of: 'moon-starship',
        at: TOUCHDOWN - INSIDE,
        from: BRAKING,
        to: Infinity,
      },
    },
    {
      id: 'starship-tower',
      phases: [{ from: COUNTDOWN, look: 'starship-tower', name: 'Launch tower' }],
      burns: [[later(LIFTOFF, LAUNCH.ignition), later(LIFTOFF, 8)]],
      rest: {
        ...{ on: 'earth', of: 'moon-starship', at: LIFTOFF + INSIDE },
        ...{ from: COUNTDOWN, to: AWAY_FROM_PAD + INSIDE },
      },
      // The ground is drawn so far below the level of the sea there: see `site` of the Earth.
      lowers: [[COUNTDOWN, 0.012]],
    },
  ],
  stages: [
    {
      id: 'launch',
      name: 'Launch',
      start: later(LIFTOFF, -14),
      seconds: 34,
      beats: [
        [4, later(LIFTOFF, -3)],
        [6.5, LIFTOFF],
        [12, later(LIFTOFF, 9)],
        [17, later(LIFTOFF, 27)],
        [22, later(LIFTOFF, 62)],
        [27, later(LIFTOFF, 122)],
        [31, later(LIFTOFF, 139)],
      ],
      craft: 'moon-starship',
      center: 'earth',
      text: 'Upcoming: nobody has flown this yet. Starship is to lift off on the 33 engines of its booster, Super Heavy. Together they are 124 m tall. The crew comes later, in a ship of its own. The date, the launch pad in Florida and the path are examples.',
    },
    {
      id: 'catch',
      name: 'Booster caught',
      start: later(LIFTOFF, 143),
      seconds: 36,
      beats: [
        [8, later(LIFTOFF, 183)],
        [15, later(LIFTOFF, 330)],
        [18, later(LIFTOFF, 360)],
        [29, CAUGHT],
        [33, later(CAUGHT, 14)],
      ],
      craft: 'super-heavy',
      center: 'earth',
      text: 'After 2 minutes and 20 seconds Starship flies on alone. The booster turns around, falls back and hovers between two arms of the launch tower, which catch it. The times are those planned for flight 16 in Texas, where the catch worked on 21 December 2026.',
    },
    {
      id: 'refill',
      name: 'Filled in orbit',
      start: AWAY_FROM_PAD,
      seconds: 28,
      beats: [
        [3, utc('04T18:56:20')],
        [9, FIRST_FILL.close],
        [15, FIRST_FILL.docked],
        [21, FIRST_FILL.off],
        [25, utc('04T19:29:00')],
      ],
      craft: 'moon-starship',
      center: 'earth',
      text: 'The way to orbit uses up most of the fuel. Tankers are to fill a depot in low orbit, and the depot then fills Starship. Drawings show them side by side. No Starship has filled another one yet. SpaceX wants to try it in 2027.',
    },
    {
      id: 'higher',
      name: 'Filled again',
      start: later(TANKING, -20),
      seconds: 30,
      beats: [
        [2, TANKING],
        [8, later(TANKING, 150)],
        [12, SECOND_FILL.from],
        [17, SECOND_FILL.close],
        [21, SECOND_FILL.docked],
        [25.5, SECOND_FILL.off],
      ],
      craft: 'moon-starship',
      center: 'earth',
      text: 'NASA’s plan of October 2026 has a second filling in a higher orbit. An older paper of SpaceX puts its highest point at about 34,500 km. Before that, more tankers have to fill the depot again, which takes much longer than the few hours here.',
    },
    {
      id: 'orion',
      name: 'Orion docks',
      start: ORION.from,
      seconds: 24,
      beats: [
        [8, utc('06T03:18:00')],
        [12, ORION.close],
        [18, ORION.docked],
      ],
      craft: 'moon-starship',
      center: 'earth',
      text: 'Four astronauts are to come in Orion, on a rocket of NASA, and dock with the nose of Starship. NASA has not decided yet whether Starship or Blue Moon, the lander of Blue Origin, brings the first crew of Artemis down. That flight is called Artemis IV.',
    },
    {
      id: 'departure',
      name: 'To the Moon',
      start: later(DEPARTURE, -40),
      seconds: 16,
      beats: [
        [2.5, DEPARTURE],
        [9.5, later(DEPARTURE, 60)],
      ],
      craft: 'moon-starship',
      center: 'earth',
      text: 'Starship is to push both ships to the Moon. It burns at the lowest point of the orbit, where a push counts most. NASA still has to change Orion so that it can be pushed like this.',
    },
    {
      id: 'outward',
      name: 'On the way',
      start: utc('06T08:00:00'),
      seconds: 14,
      craft: 'moon-starship',
      center: 'earth',
      text: 'In this example they are on their way for a little more than four and a half days. The Earth holds them back, and they get slower and slower, until they are near the Moon and it pulls them in.',
    },
    {
      id: 'orbit',
      name: 'Moon orbit',
      start: later(ARRIVAL, -60),
      seconds: 30,
      beats: [
        [3, ARRIVAL],
        [9, later(ARRIVAL, 95)],
        [13, utc('11T02:10:00')],
        [15, ORION.off],
        [21, ORION.apart],
        [26, ORION.away],
      ],
      craft: 'moon-starship',
      center: 'moon',
      text: 'Here Starship brakes both into a low orbit. An older paper of SpaceX puts that at about 120 km above the Moon. Two of the astronauts are to move over into Starship and undock, while the other two stay in Orion.',
    },
    {
      id: 'landing',
      name: 'Landing',
      start: later(BRAKING, -12),
      seconds: 46,
      beats: [
        [2, BRAKING],
        [10, later(BRAKING, 300)],
        [17, later(BRAKING, 480)],
        [24, later(BRAKING, 530)],
        [31, later(BRAKING, MOON_LANDING.upper)],
        [42, TOUCHDOWN],
      ],
      craft: 'moon-starship',
      center: 'moon',
      text: 'In this example the big engines brake Starship for ten minutes. As in an older plan, smaller ones halfway up its body take over for the last part, so that less dust and fewer stones fly. The place is an example too: a ridge near the south pole.',
    },
    {
      id: 'steps',
      name: 'First steps',
      start: base(1),
      seconds: 26,
      beats: [[2, base(16)]],
      craft: 'moon-starship',
      center: 'moon',
      text: 'A lift is to bring two astronauts down from the cabin, about 35 m. NASA aims at two walks at first, of about two hours each. The Sun stays low all day at the pole, so shadows are 25 to 50 times as long as what throws them.',
    },
    {
      id: 'outpost',
      name: 'Base begins',
      start: base(MOON_BASE.outpost),
      seconds: film(MOON_BASE.outpost, MOON_BASE.living),
      craft: 'moon-starship',
      center: 'moon',
      when: '2029 to 2032',
      facts: [
        ['Crews', 'every six months at first'],
        ['Small reactor', '20 kW, ready to launch by 2030'],
        ['Sun at the best places', '92% of the time, 2 m above the ground'],
        ['Longest dark time there', 'mostly 3 to 5 days'],
      ],
      text: 'NASA wants to stay. Landers are to bring rovers, a drill and solar cells on high masts, and at first a crew is to come every six months. A small reactor is to give 20 kW even when the Sun is gone. Where things stand is made up.',
    },
    {
      id: 'living',
      name: 'Living there',
      start: base(MOON_BASE.living),
      seconds: film(MOON_BASE.living, MOON_BASE.goal),
      craft: 'moon-starship',
      center: 'moon',
      when: 'From 2032 on',
      facts: [
        ['Crew at first', '2, for up to 28 days'],
        ['Crew later', '4 at all times'],
        ['Trips in the large rover', 'up to 28 days'],
        ['Ships land', '1 km away in older plans'],
      ],
      text: 'Houses are to come next, for two people for up to 28 days at first, and later for four at all times. Moon dust on top would keep off radiation, an idea from studies. Ships are to land far away, because their engines throw stones. Here they are closer.',
    },
    {
      id: 'goal',
      name: "SpaceX's goal",
      start: base(MOON_BASE.goal),
      seconds: film(MOON_BASE.goal, MOON_BASE.end),
      craft: 'moon-starship',
      center: 'moon',
      when: 'No fixed date',
      facts: [
        ['Elon Musk in February 2026', 'a city in less than 10 years'],
        ['Cargo on one ship', 'up to 100 t, says SpaceX'],
      ],
      text: 'SpaceX wants more: Elon Musk speaks of a city that grows by itself, with factories, and of a long track with magnets that throws cargo into space without a rocket. It has given no fixed date and has not named a place. The picture here is our guess.',
    },
  ],
  marks: [
    { tdb: TANKING, label: 'Higher orbit' },
    { tdb: ORION.docked, label: 'Orion docks' },
    { tdb: DEPARTURE, label: 'Burn for the Moon' },
  ],
});
