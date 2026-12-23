import { placeFrom } from '@/core/cosmos/sky.ts';
import { DAYS_PER_JULIAN_YEAR } from '@/core/constants.ts';
import type { Vec3 } from '@/core/math/vec3.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { LIGHT_YEAR_KM, starDistanceKm, starPosition } from '@/core/stars/position.ts';
import { calendarToTdb } from '@/core/time/index.ts';

/** Messages that people sent to the stars on purpose, with large radio dishes. */

export interface Message {
  id: string;
  /** The name of the project, which several messages can share. */
  name: string;
  /** The star that it was aimed at. */
  target: string;
  /** Id of that star on the map of nearby stars, if it is there. */
  star: string | null;
  /** Years, with the part of the year. */
  sent: number;
  arrives: number;
  /** Light-years. */
  distance: number;
  /** Km from the Sun on ecliptic axes. */
  position: Readonly<Vec3>;
  text: string;
}

export const yearOf = (year: number, month: number, day: number): number =>
  2000 + calendarToTdb(year, month, day) / DAYS_PER_JULIAN_YEAR;

type Aim =
  { star: string; name?: string } | { name: string; ra: number; dec: number; distance: number };
type Day = readonly [year: number, month: number, day: number];

const byId = new Map(stars.map((star) => [star.id, star]));

function message(id: string, name: string, day: Day, aim: Aim, text: string): Message {
  const sent = yearOf(...day);
  const star = 'star' in aim ? byId.get(aim.star)! : null;
  const position = star
    ? starPosition(star, 0)
    : 'ra' in aim
      ? placeFrom(aim.ra, aim.dec, aim.distance * LIGHT_YEAR_KM)
      : ([0, 0, 0] as Vec3);
  const distance = star
    ? starDistanceKm(star) / LIGHT_YEAR_KM
    : (aim as { distance: number }).distance;
  return {
    ...{ id, name, sent, distance, position, text },
    target: aim.name ?? star!.name,
    star: star?.id ?? null,
    arrives: sent + distance,
  };
}

const far = (name: string, ra: number, dec: number, distance: number): Aim => ({
  ...{ name, ra, dec, distance },
});

const COSMIC_CALL =
  'Pages of numbers, physics and biology that start from simple sums, sent from Yevpatoria in Crimea.';
const COSMIC_CALL_2 =
  'The second Cosmic Call, on 6 July 2003, sent from Yevpatoria in Crimea to five stars like the Sun.';
const TEEN_AGE =
  'Teenagers from Russia chose what went into it: music for the theremin, drawings and greetings. Sent from Yevpatoria in Crimea.';
const RUBISCO =
  'The genes of RuBisCO, the protein with which plants take up carbon dioxide. Joe Davis sent it from Arecibo, 35 years after the first message.';

/** Places are for J2000. */
export const messages: readonly Message[] = [
  message(
    ...(['arecibo', 'Arecibo message', [1974, 11, 16]] as const),
    far('Star cluster M13', 250.42, 36.46, 22_200),
    'The first strong message. 1,679 ones and zeros make a picture with numbers, atoms, a human figure and the solar system. It took about three minutes. By the time it is there, the stars of M13 will have moved on.',
  ),
  message(
    ...(['altair', 'Message to Altair', [1983, 8, 15]] as const),
    { star: 'altair' },
    'Two Japanese astronomers sent 13 pictures from a dish at Stanford, about atoms, DNA and how life evolved. It arrived in the spring of 2000. In August 2023 a dish in Japan listened for an answer.',
  ),
  message(
    'cosmic-call-1a',
    'Cosmic Call',
    [1999, 5, 24],
    far('16 Cygni A', 295.4537, 50.5253, 70.5),
    COSMIC_CALL,
  ),
  message(
    'cosmic-call-1b',
    'Cosmic Call',
    [1999, 6, 30],
    far('15 Sagittae', 301.0258, 17.07, 57.6),
    COSMIC_CALL,
  ),
  message(
    'cosmic-call-1c',
    'Cosmic Call',
    [1999, 6, 30],
    far('HD 178428', 286.9888, 16.8533, 68.3),
    COSMIC_CALL,
  ),
  message(
    'cosmic-call-1d',
    'Cosmic Call',
    [1999, 7, 1],
    far('Gliese 777', 300.9058, 29.8967, 51.8),
    COSMIC_CALL,
  ),
  message(
    'teen-age-a',
    'Teen Age Message',
    [2001, 8, 29],
    far('HD 197076', 310.1883, 19.9353, 68.5),
    TEEN_AGE,
  ),
  message('teen-age-b', 'Teen Age Message', [2001, 9, 3], { star: '47-ursae-majoris' }, TEEN_AGE),
  message(
    'teen-age-c',
    'Teen Age Message',
    [2001, 9, 3],
    far('37 Geminorum', 103.8275, 25.3756, 56.3),
    TEEN_AGE,
  ),
  message(
    'teen-age-d',
    'Teen Age Message',
    [2001, 9, 3],
    far('HD 126053', 215.8137, 1.2416, 57.4),
    TEEN_AGE,
  ),
  message(
    'teen-age-e',
    'Teen Age Message',
    [2001, 9, 4],
    far('HD 76151', 133.5746, -5.4344, 55.7),
    TEEN_AGE,
  ),
  message(
    'teen-age-f',
    'Teen Age Message',
    [2001, 9, 4],
    far('HD 193664', 304.3804, 66.8539, 57.4),
    TEEN_AGE,
  ),
  message(
    'cosmic-call-2a',
    'Cosmic Call 2',
    [2003, 7, 6],
    { star: 'gj-49', name: 'Gliese 49' },
    COSMIC_CALL_2,
  ),
  message(
    'cosmic-call-2b',
    'Cosmic Call 2',
    [2003, 7, 6],
    far('Gliese 208', 84.1291, 11.3279, 37.1),
    COSMIC_CALL_2,
  ),
  message('cosmic-call-2c', 'Cosmic Call 2', [2003, 7, 6], { star: '55-cancri' }, COSMIC_CALL_2),
  message(
    'cosmic-call-2d',
    'Cosmic Call 2',
    [2003, 7, 6],
    far('HD 10307', 25.4467, 42.6136, 41.2),
    COSMIC_CALL_2,
  ),
  message(
    'cosmic-call-2e',
    'Cosmic Call 2',
    [2003, 7, 6],
    { star: '47-ursae-majoris' },
    COSMIC_CALL_2,
  ),
  message(
    ...(['beatles', 'Across the Universe', [2008, 2, 4]] as const),
    far('Polaris', 37.9529, 89.2642, 431),
    'The song of the Beatles, for the 50th birthday of NASA. NASA’s Deep Space Network sent it towards the Pole Star.',
  ),
  message(
    ...(['message-from-earth', 'A Message From Earth', [2008, 10, 9]] as const),
    { star: 'gj-581', name: 'Gliese 581' },
    '501 texts and pictures that people had picked on a social network, sent from Yevpatoria in Crimea.',
  ),
  message(
    ...(['hello-from-earth', 'Hello From Earth', [2009, 8, 28]] as const),
    { star: 'gj-581', name: 'Gliese 581' },
    'Short greetings from visitors of a web page, sent from the dish at Tidbinbilla in Australia.',
  ),
  message('rubisco-a', 'RuBisCO Stars', [2009, 11, 7], { star: 'teegardens-star' }, RUBISCO),
  message('rubisco-b', 'RuBisCO Stars', [2009, 11, 7], { star: 'tz-arietis' }, RUBISCO),
  message('rubisco-c', 'RuBisCO Stars', [2009, 11, 7], { star: 'kappa1-ceti' }, RUBISCO),
  message(
    ...(['wow-reply', 'Wow! Reply', [2012, 8, 15]] as const),
    { star: '55-cancri' },
    'Thousands of tweets, sent from Arecibo 35 years after the unexplained “Wow!” signal of 1977. Two other stars were targets too.',
  ),
  message(
    ...(['lone-signal', 'Lone Signal', [2013, 6, 17]] as const),
    { star: 'gj-526', name: 'Gliese 526' },
    'Text messages from anybody, sent from the Jamesburg dish in California in the summer of 2013.',
  ),
  message(
    ...(['luyten', 'Sónar Calling GJ273b', [2017, 10, 16]] as const),
    { star: 'luytens-star' },
    'Short pieces of music with a guide to clocks and counting, sent from Tromsø in Norway to a star with a planet that may have water.',
  ),
];

export const MESSAGE_SOURCES = [
  'Messages to the stars, dates and targets: Wikipedia, List of interstellar radio messages',
  'Their arrival: Zaitsev 2006, arXiv physics/0610031, and the distance of each star',
  'Message to Altair, Lone Signal: Wikipedia. Across the Universe: NASA Jet Propulsion Laboratory. RuBisCO Stars: MIT News 2009',
  'Arecibo message: Cornell University, It’s the 25th anniversary of Earth’s first attempt to phone E.T.',
];
