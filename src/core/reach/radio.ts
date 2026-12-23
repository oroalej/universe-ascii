import { wayThrough } from '@/core/stories/smoothWay.ts';
import { type StageText, tellCourse } from '@/core/stories/course.ts';
import { yearOf } from '@/core/reach/messages.ts';

/** Our radio waves on their way through the stars. A year in this story puts each of them where it was then. */

export interface Broadcast {
  id: string;
  /** With the part of the year. */
  year: number;
  name: string;
  text: string;
  /** The name of its ring on the map, if it has one. */
  ring?: string;
  /** Whether it got out into space. Long waves mostly come back from the upper air. */
  escapes: boolean;
}

export const broadcasts: readonly Broadcast[] = [
  {
    ...{ id: 'marconi', year: yearOf(1901, 12, 12), escapes: false, ring: 'Marconi' },
    name: 'Radio across the Atlantic',
    text: 'Guglielmo Marconi hears three clicks from England in Newfoundland. The waves were so long that the electric upper layers of the air sent them back down. That is how they got around the Earth, and why hardly any got out.',
  },
  {
    ...{ id: 'kdka', year: yearOf(1920, 11, 2), escapes: false, ring: 'First radio stations' },
    name: 'Radio for everybody',
    text: 'KDKA in Pittsburgh reads out the results of an election, with 100 watts. Most of this medium-wave radio stayed below the upper air too.',
  },
  {
    ...{ id: 'berlin', year: yearOf(1935, 3, 22), escapes: true },
    name: 'Television in Berlin',
    text: 'The first regular television service starts. In August 1936 it shows the Olympic Games to about 160,000 people.',
  },
  {
    ...{ id: 'bbc', year: yearOf(1936, 11, 2), escapes: true, ring: 'First television' },
    name: 'Television in London',
    text: 'The BBC starts its television service, with pictures on 45 megahertz. Waves this short go straight through the upper air. From here on, broadcasts really leave the Earth.',
  },
  {
    ...{ id: 'diana', year: yearOf(1946, 1, 10), escapes: true, ring: 'Moon radar' },
    name: 'An echo from the Moon',
    text: 'Project Diana aims a radar at the Moon and hears it come back after two and a half seconds. It proves that radio can get out into space.',
  },
  {
    ...{ id: 'sputnik', year: yearOf(1957, 10, 4), escapes: true, ring: 'Sputnik' },
    name: 'Sputnik',
    text: 'The first satellite beeps on 20 and 40 megahertz with one watt.',
  },
  {
    ...{ id: 'bmews', year: yearOf(1960, 10, 1), escapes: true },
    name: 'Watching for missiles',
    text: 'Huge radars in Greenland begin to scan the sky for missiles. A study in 1978 found that such radars are the strongest sign of us, far stronger than television.',
  },
  {
    ...{ id: 'apollo', year: yearOf(1969, 7, 20), escapes: true, ring: 'Moon landing' },
    name: 'The Moon landing',
    text: 'About 650 million people watch Neil Armstrong step onto the Moon. Pictures and voices come down as radio, and go out again as television.',
  },
  {
    ...{ id: 'arecibo', year: yearOf(1974, 11, 16), escapes: true, ring: 'Arecibo message' },
    name: 'The Arecibo message',
    text: 'For the first time people send a strong message to other stars on purpose. The radar of the same dish could be noticed about 12,000 light-years away by a telescope as good as our best.',
  },
  {
    ...{ id: 'phones', year: yearOf(1991, 7, 1), escapes: true, ring: 'Mobile phones' },
    name: 'Digital mobile phones',
    text: 'The first call on the GSM network, in Finland. Today the masts for mobile phones all over the world add up, but each is weak: all of them together could be noticed from about 4 light-years.',
  },
];

/** Between these years the main part of the bubble was made: waves that got out, until today. */
export const FIRST_ESCAPE = broadcasts.find(({ escapes }) => escapes)!.year;
export const FIRST_RADIO = broadcasts[0].year;

/**
 * How the strength of the rings follows the years: a sketch. Nobody added up what the Earth sent out in each year. It
 * grew with television and radar after 1945; since then the strongest television transmitters have become fewer.
 */
export const soundOf = wayThrough([
  [1895, 0],
  [1901, 0.02],
  [1915, 0.07],
  [1930, 0.13],
  [1936, 0.2],
  [1945, 0.34],
  [1955, 0.6],
  [1965, 0.85],
  [1980, 1],
  [1995, 0.95],
  [2010, 0.75],
  [2026, 0.65],
]);

const STAGES: readonly StageText[] = [
  {
    id: 'first',
    name: 'First radio',
    also: 'radio bubble marconi long waves ionosphere',
    seconds: 9,
    text: 'The first radio waves are long. The upper air reflects them like a mirror, so hardly any get out. If a trace of them did, it is the dim edge of the bubble.',
  },
  {
    id: 'television',
    name: 'Television gets out',
    also: 'bbc 1936 olympics broadcast',
    seconds: 9,
    text: 'Television needs short waves, and those go straight out into space. From 1935 on, a bubble of radio grows around the Earth, by one light-year each year.',
  },
  {
    id: 'space',
    name: 'Radar joins in',
    also: 'apollo sputnik project diana missiles',
    seconds: 11,
    text: 'After the war thousands of transmitters and strong radars go on air. The rings show how loud we were in each year. Star after star comes to lie within the bubble.',
  },
  {
    id: 'messages',
    name: 'Messages to the stars',
    also: 'arecibo message cosmic call seti meti altair',
    seconds: 15,
    text: 'Since 1974 people have also aimed messages at certain stars, in narrow beams. Each spark is a message on its way. The brightest signal of the Earth now goes to a few places only.',
  },
  {
    id: 'today',
    name: 'Today',
    also: 'now who can hear us',
    seconds: 5,
    text: 'This is how far everything we ever sent has got. Vega now gets what we sent 25 years ago. Behind the edge, nobody can know yet that there is radio on the Earth.',
  },
  {
    id: 'ahead',
    name: 'Still on the way',
    also: 'when will messages arrive future',
    seconds: 11,
    text: 'The years up to 2070. One after the other the messages arrive. An answer needs just as long to come back.',
  },
  {
    id: 'speck',
    name: 'In the Milky Way',
    also: 'how small is our bubble galaxy size',
    seconds: 12,
    text: 'The whole bubble, seen from outside the Milky Way. More than a hundred years of radio have only covered a dot. The galaxy is about 100,000 light-years wide.',
  },
];

/** Story seconds and years. `today` is where the story waits a little. */
export function tellRadio(today: number) {
  return tellCourse(
    STAGES,
    wayThrough([
      [0, 1897],
      [9, 1927],
      [18, 1946],
      [29, 1973],
      [36, 1998],
      [43, today - 0.4],
      [44, today - 0.01],
      [49, today + 0.01],
      [60, 2069],
      [63, 2070],
      [72, 2070.5],
    ]),
  );
}

/** What a telescope as good as our best could notice of us, and from how far away. */
export const signs: readonly (readonly [what: string, lightYears: number, text: string])[] = [
  [
    'Radar of the Arecibo dish',
    12_000,
    'only for whoever was in its narrow beam. The dish fell down in 2020',
  ],
  ['Deep Space Network', 65, 'the beams with which we talk to our spacecraft'],
  ['Laser pulse', 5.9, 'a flash from a large laser'],
  ['Dirty air', 5.7, 'nitrogen dioxide from burning coal, oil and gas'],
  ['Mobile phones', 4, 'all masts of the world together'],
  ['City lights', 0.036, 'a hundredth of the way to the next star'],
];

/** Star systems found within 10 parsecs, per cubic light-year: 339 of them, Reylé et al. 2021. */
const CROWD = 339 / ((4 / 3) * Math.PI * 32.616 ** 3);
/** About how many star systems are within some light-years, if they are as close together as they are around us. */
export const systemsWithin = (lightYears: number): number =>
  CROWD * (4 / 3) * Math.PI * lightYears ** 3;

export const RADIO_SOURCES = [
  'Which waves get through the upper air: NASA Radio JOVE; Wikipedia, Skywave and F region',
  'Strongest signs of us: Sullivan, Brown & Wetherill 1978, Science 199, 377',
  'How far away each could be noticed: Sheikh et al. 2025, AJ 169, 118, arXiv 2502.02614',
  'Star systems in the bubble: as many per volume as within 10 parsecs, Reylé et al. 2021, A&A 650, A201',
  'First broadcasts: BBC; Science Museum; Engineering and Technology History Wiki (KDKA, Project Diana); Wikipedia, GSM',
  'Mobile phones as a sign of us: Saide et al. 2023, MNRAS 522, 2393',
];
