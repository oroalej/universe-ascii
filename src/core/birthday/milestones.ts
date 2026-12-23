import { calendarToTdb } from '@/core/time/index.ts';

/** A day on which something in space happened for the first time. */
export interface Milestone {
  id: string;
  tdb: number;
  title: string;
  detail: string;
  /** What there is to see of it here: a body, a planet of another star, or something in the line-up of sizes. */
  focus: string;
  source: string;
}

const CBS = 'CBS News, Timeline: Early space exploration';

/** By date. What people landed on and flew past is in lists of its own. */
export const milestones: readonly Milestone[] = [
  {
    ...{ id: 'pluto-1930', tdb: calendarToTdb(1930, 2, 18, 12), focus: 'pluto' },
    title: 'Pluto is found',
    detail: 'Clyde Tombaugh sees it move between two photographic plates.',
    source: 'EarthSky, Clyde Tombaugh discovered Pluto on February 18, 1930',
  },
  {
    ...{ id: 'sputnik-1957', tdb: calendarToTdb(1957, 10, 4, 12), focus: 'earth' },
    title: 'The first satellite',
    detail: 'Sputnik 1 goes into orbit and beeps.',
    source: 'NASA History, Sputnik and the dawn of the space age',
  },
  {
    ...{ id: 'gagarin-1961', tdb: calendarToTdb(1961, 4, 12, 12), focus: 'earth' },
    title: 'The first human in space',
    detail: 'Yuri Gagarin flies once around the Earth.',
    source: CBS,
  },
  {
    ...{ id: 'tereshkova-1963', tdb: calendarToTdb(1963, 6, 16, 12), focus: 'earth' },
    title: 'The first woman in space',
    detail: 'Valentina Tereshkova flies for three days.',
    source: CBS,
  },
  {
    ...{ id: 'leonov-1965', tdb: calendarToTdb(1965, 3, 18, 12), focus: 'earth' },
    title: 'The first walk in space',
    detail: 'Alexei Leonov leaves his ship, Voskhod 2.',
    source: CBS,
  },
  {
    ...{ id: 'salyut-1971', tdb: calendarToTdb(1971, 4, 19, 12), focus: 'earth' },
    title: 'The first space station',
    detail: 'Salyut 1 is launched.',
    source: 'NASA History, Launch of Salyut, the world’s first space station',
  },
  {
    ...{ id: '51-pegasi-1995', tdb: calendarToTdb(1995, 10, 6, 12), focus: '51-pegasi-b' },
    title: 'A planet of another sun',
    detail: 'The first planet around a star like the Sun is announced: 51 Pegasi b.',
    source: 'EarthSky, 51 Pegasi b, announced on October 6, 1995',
  },
  {
    ...{ id: 'voyager-1998', tdb: calendarToTdb(1998, 2, 17, 22, 10), focus: 'voyager-1' },
    title: 'Voyager 1 is farthest',
    detail: 'It passes Pioneer 10 and is now farther away than anything else that people made.',
    source: 'JPL, Voyager 1 now most distant human-made object in space',
  },
  {
    ...{ id: 'station-2000', tdb: calendarToTdb(2000, 11, 2, 12), focus: 'iss' },
    title: 'People move into the space station',
    detail: 'Since that day there has always been somebody in space.',
    source: 'NASA, The International Space Station marks 25 years of continuous human presence',
  },
  {
    ...{ id: 'm87-2019', tdb: calendarToTdb(2019, 4, 10, 12), focus: 'size-m87' },
    title: 'The first picture of a black hole',
    detail: 'It shows the shadow of the one in the galaxy M87.',
    source: 'ESO press release eso1907',
  },
  {
    ...{ id: 'webb-2022', tdb: calendarToTdb(2022, 7, 12, 12), focus: 'jwst' },
    title: 'First pictures from James Webb',
    detail: 'The largest telescope in space starts its work.',
    source: 'NASA, NASA reveals Webb telescope’s first images of unseen universe',
  },
  {
    ...{ id: 'artemis-2026', tdb: calendarToTdb(2026, 4, 1, 12), focus: 'moon' },
    title: 'People fly around the Moon again',
    detail: 'Artemis II takes four people farther out than anybody before.',
    source: 'NASA, Artemis II mission milestones',
  },
  {
    ...{ id: 'light-day-2026', tdb: calendarToTdb(2026, 11, 18, 12), focus: 'voyager-1' },
    title: 'One light-day away',
    detail: 'Voyager 1 is so far out that its signals take a whole day to reach us.',
    source: 'ScienceAlert, Voyager 1 is the first spacecraft to reach one light-day from Earth',
  },
];
