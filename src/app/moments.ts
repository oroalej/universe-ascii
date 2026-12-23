import type { ActiveMoon } from '@/app/plumes.ts';
import { cometStory, fragmentById } from '@/core/collisions/comet.ts';
import { dartStory } from '@/core/collisions/dart.ts';
import type { CollisionId } from '@/core/collisions/story.ts';
import { FIRST_WAVE } from '@/core/gravity/firstWave.ts';
import { EVENT } from '@/core/kilonova/event.ts';
import type { SurfacePoint } from '@/core/orientation/index.ts';
import type { CometId } from '@/core/physics/cometTails.ts';
import type { BeltPlanet } from '@/core/physics/radiationBelts.ts';
import type { MotionFrameId } from '@/core/physics/solarMotion.ts';
import { calendarToTdb } from '@/core/time/index.ts';
import type { VisitorId } from '@/core/visitors/index.ts';

/** A date worth visiting, with the view that shows it best. */
export interface Moment {
  id: string;
  title: string;
  detail: string;
  /** TDB days since J2000. */
  tdb: number;
  focus: string;
  /** Camera distance, km. Omit for the body's default close-up. */
  distance?: number;
  /** Look at the focus from the direction of this body. */
  seenFrom?: string;
  /** Look down on this place, in degrees; longitude east of Greenwich. */
  above?: SurfacePoint;
  /**
   * Camera angles in radians: from the ecliptic, or for a satellite from its line of flight, with
   * the ground below.
   */
  yaw?: number;
  pitch?: number;
  /** Simulated seconds per second. */
  rate: number;
  motion?: MotionFrameId;
  /** A solar eclipse, seen from where nearly all of its path is in view. `tdb` is its middle. */
  eclipse?: boolean;
  /** What the Sun throws out, from up close. */
  eruptions?: boolean;
  /** The tails of this comet, from the side. */
  tails?: CometId;
  /** A storm on a planet, see app/weather.ts, from a camera that turns with it. */
  weather?: string;
  /** Two black holes that collide. */
  merger?: boolean;
  /** Two neutron stars that collide. */
  kilonova?: boolean;
  /** A comet or a spacecraft that hits something: which story, and the stage that it starts with. */
  collision?: { id: CollisionId; stage: string };
  /** The asteroid Apophis on its way past the Earth. */
  apophis?: boolean;
  /** The plumes of a moon, from where they are seen best. */
  plumes?: ActiveMoon;
  /** The belts of particles around this planet, cut open. */
  belts?: BeltPlanet;
  /** The story of this visitor from another star, from its discovery on. */
  visitor?: VisitorId;
}

const AU = 149_597_870.7;

export const moments: readonly Moment[] = [
  {
    id: 'cities-at-night',
    title: 'Cities at night, 22 Dec 2026',
    detail: 'East Asia around midnight, while the space station crosses the Philippines.',
    tdb: calendarToTdb(2026, 12, 22, 16, 3),
    focus: 'earth',
    distance: 21_000,
    above: { lat: 16, lon: 114 },
    rate: 60,
  },
  {
    id: 'station-over-manila',
    title: 'Ride the space station, 22 Dec 2026',
    detail: 'Over Borneo and the Philippines in the dark, just after midnight in Manila.',
    tdb: calendarToTdb(2026, 12, 22, 16, 8),
    focus: 'iss',
    yaw: -1.9,
    pitch: 0.5,
    rate: 10,
  },
  {
    id: 'iss-aurora',
    title: 'Northern lights from the space station',
    detail: 'Over Ontario before sunrise on 26 December 2026, looking north across Hudson Bay.',
    tdb: calendarToTdb(2026, 12, 26, 10, 15),
    focus: 'iss',
    yaw: -1.6,
    pitch: 0.36,
    rate: 10,
  },
  {
    id: 'encke-2027',
    title: 'Comet Encke grows a tail, Feb 2027',
    detail:
      'On 10 February it passes the Sun at a third of the Earth’s distance, and wakes up on the way.',
    tdb: calendarToTdb(2027, 1, 18),
    focus: 'encke',
    rate: 86_400,
    tails: 'encke',
  },
  {
    id: 'storm-2024',
    title: 'The great aurora, 11 May 2024',
    detail:
      'The strongest solar storm in two decades lights up the sky as far as the southern United States.',
    tdb: calendarToTdb(2024, 5, 11, 4, 30),
    focus: 'earth',
    distance: 19_000,
    above: { lat: 48, lon: -95 },
    rate: 60,
  },
  {
    id: 'belts-2024',
    title: 'A new radiation belt, May 2024',
    detail:
      'The great storm fills the gap between the belts with electrons, for about three months.',
    tdb: calendarToTdb(2024, 5, 10, 6),
    focus: 'earth',
    rate: 6 * 3600,
    belts: 'earth',
  },
  {
    id: 'eruptions-2024',
    title: 'The Sun before that storm, 8 May 2024',
    detail: 'One group of spots flares again and again, and throws cloud after cloud at the Earth.',
    tdb: calendarToTdb(2024, 5, 8, 20, 30),
    focus: 'sun',
    rate: 600,
    eruptions: true,
  },
  {
    id: 'roman-2026',
    title: 'A new telescope flies out, Aug 2026',
    detail: 'Roman leaves the Earth and joins James Webb and Euclid, far beyond the Moon.',
    tdb: calendarToTdb(2026, 8, 27),
    focus: 'earth',
    distance: 4.4e6,
    pitch: 0.75,
    rate: 5 * 86_400,
  },
  {
    id: 'first-wave-2015',
    title: 'The first gravitational wave, 14 Sep 2015',
    detail: 'Two black holes became one, 1.2 billion years ago. That day the shaking reached us.',
    tdb: FIRST_WAVE.arrival,
    focus: 'sun',
    rate: 1,
    merger: true,
  },
  {
    id: 'kilonova-2017',
    title: 'Two neutron stars collide, 17 Aug 2017',
    detail: 'Seen in gravitational waves and in every kind of light. The crash made gold.',
    tdb: EVENT.arrival,
    focus: 'sun',
    rate: 1,
    kilonova: true,
  },
  {
    id: 'comet-crash-1994',
    title: 'A comet hits Jupiter, 16 Jul 1994',
    detail: 'The first of 21 pieces of Shoemaker-Levy 9. Hubble saw its plume rise over the edge.',
    tdb: cometStory.event + fragmentById('A').hit,
    focus: 'jupiter',
    rate: 1,
    collision: { id: 'comet', stage: 'first-strike' },
  },
  {
    id: 'dart-2022',
    title: 'DART hits an asteroid, 26 Sep 2022',
    detail: 'The first test of how to push an asteroid off its course.',
    tdb: dartStory.event,
    focus: 'sun',
    rate: 1,
    collision: { id: 'dart', stage: 'last-pictures' },
  },
  {
    id: 'voyager-1-2012',
    title: 'Voyager 1 leaves the solar wind, Aug 2012',
    detail: 'The first thing made by people to get out between the stars.',
    tdb: calendarToTdb(2012, 6, 1),
    focus: 'voyager-1',
    distance: 230 * AU,
    yaw: 5.6,
    pitch: 0.3,
    rate: 5 * 86_400,
  },
  {
    id: 'parker-2024',
    title: 'Closest flight past the Sun, Dec 2024',
    detail: 'Parker Solar Probe passes 6.1 million km above the surface at 191 km/s.',
    tdb: calendarToTdb(2024, 12, 22, 12),
    focus: 'sun',
    distance: 4.2e7,
    pitch: 0.7,
    rate: 6 * 3600,
  },
  {
    id: 'mars-storm-2018',
    title: 'Dust swallows Mars, June 2018',
    detail:
      'One storm grows around the whole planet in four weeks, and ends the rover Opportunity.',
    tdb: calendarToTdb(2018, 5, 30, 7, 25),
    focus: 'mars',
    rate: 86_400,
    weather: 'mars-storm-2018',
  },
  {
    id: 'lunar-eclipse-2029',
    title: 'Total lunar eclipse, 26 Jun 2029',
    detail:
      'The Moon crosses almost the middle of the Earth’s shadow, and is fully inside for 102 minutes.',
    tdb: calendarToTdb(2029, 6, 26, 1, 0),
    focus: 'moon',
    distance: 8_000,
    seenFrom: 'earth',
    rate: 600,
  },
  {
    id: 'apophis-2029',
    title: 'Apophis passes Earth, 13 Apr 2029',
    detail: 'A 420 m asteroid comes closer than the ring of TV satellites.',
    tdb: calendarToTdb(2029, 4, 13, 19, 27),
    focus: 'apophis',
    rate: 1,
    apophis: true,
  },
  {
    id: 'storm-1989',
    title: 'The storm that cut off Quebec, Mar 1989',
    detail: 'At 7:44 UTC on the 13th, currents in the ground shut down the power of six million.',
    tdb: calendarToTdb(1989, 3, 13, 7, 40),
    focus: 'earth',
    distance: 19_000,
    above: { lat: 58, lon: -72 },
    rate: 60,
  },
  {
    id: 'halley-1986',
    title: 'Halley’s Comet at perihelion, Feb 1986',
    detail: 'The last visit. It returns in July 2061.',
    tdb: calendarToTdb(1985, 11, 20),
    focus: 'sun',
    distance: 3.6 * AU,
    rate: 5 * 86_400,
  },
  {
    id: 'hale-bopp-1997',
    title: 'The two tails of Hale-Bopp, Mar 1997',
    detail:
      'A blue tail of gas and a bent one of dust, each about as long as from the Sun to the Earth.',
    tdb: calendarToTdb(1997, 3, 10),
    focus: 'hale-bopp',
    rate: 86_400,
    tails: 'hale-bopp',
  },
  {
    id: 'oumuamua-2017',
    title: 'The first visitor from another star, Oct 2017',
    detail: '’Oumuamua is found when it has already passed the Sun and the Earth.',
    tdb: calendarToTdb(2017, 10, 19, 12),
    focus: 'oumuamua',
    rate: 86_400,
    visitor: 'oumuamua',
  },
  {
    id: 'borisov-2019',
    title: 'The first comet from another star, Aug 2019',
    detail: 'Gennadiy Borisov finds it with a telescope that he built himself.',
    tdb: calendarToTdb(2019, 8, 30, 1),
    focus: 'borisov',
    rate: 86_400,
    visitor: 'borisov',
  },
  {
    id: 'atlas-2025',
    title: '3I/ATLAS comes from another star, Jul 2025',
    detail: 'The third visitor is the fastest. It flies past Mars, the Sun and Jupiter.',
    tdb: calendarToTdb(2025, 7, 1, 5),
    focus: 'atlas-3i',
    rate: 86_400,
    visitor: 'atlas-3i',
  },
  {
    id: 'conjunction-2020',
    title: 'Jupiter and Saturn align, 21 Dec 2020',
    detail: 'From Earth they appeared a tenth of a degree apart, the closest since 1623.',
    tdb: calendarToTdb(2020, 12, 21, 18, 0),
    focus: 'sun',
    distance: 27 * AU,
    pitch: 1.2,
    rate: 86_400,
  },
  {
    id: 'eclipse-1919',
    title: 'The eclipse that tested Einstein, May 1919',
    detail: 'From Brazil and Príncipe, astronomers measured how the Sun bends the light of stars.',
    tdb: calendarToTdb(1919, 5, 29, 13, 8),
    focus: 'earth',
    rate: 600,
    eclipse: true,
  },
  {
    id: 'voyager-1977',
    title: 'The Grand Tour line-up, Aug 1977',
    detail: 'The arrangement of the outer planets that let Voyager 2 visit all four.',
    tdb: calendarToTdb(1977, 8, 20),
    focus: 'sun',
    distance: 85 * AU,
    pitch: 1.2,
    rate: 30 * 86_400,
  },
  {
    id: 'io-1979',
    title: 'Volcanoes found on Io, Mar 1979',
    detail: 'Voyager 1 sees nine plumes, the first eruptions known outside the Earth.',
    tdb: calendarToTdb(1979, 3, 5, 12),
    focus: 'io',
    rate: 60,
    plumes: 'io',
  },
  {
    id: 'tvashtar-2007',
    title: 'Tvashtar erupts on Io, 1 Mar 2007',
    detail: 'New Horizons films a plume 330 km high on its way to Pluto.',
    tdb: calendarToTdb(2007, 3, 1),
    focus: 'io',
    rate: 60,
    plumes: 'io',
  },
  {
    id: 'triton-1989',
    title: 'Dark geysers on Triton, 25 Aug 1989',
    detail: 'Voyager 2 finds columns 8 km high, with clouds that drift over 100 km downwind.',
    tdb: calendarToTdb(1989, 8, 25, 4),
    focus: 'triton',
    rate: 600,
    plumes: 'triton',
  },
  {
    id: 'saturn-edge-2025',
    title: 'Saturn’s rings edge-on, Mar 2025',
    detail:
      'Seen from Earth the rings all but vanish, about every 15 years. This time the Sun’s glare hid it.',
    tdb: calendarToTdb(2025, 3, 23, 16, 0),
    focus: 'saturn',
    seenFrom: 'earth',
    distance: 420_000,
    rate: 3600,
  },
];

/** Moments still to come, soonest first, and those that are over, latest first. */
export function splitMoments(now: number): { upcoming: Moment[]; past: Moment[] } {
  const byDate = [...moments].sort((a, b) => a.tdb - b.tdb);
  return {
    upcoming: byDate.filter(({ tdb }) => tdb > now),
    past: byDate.filter(({ tdb }) => tdb <= now).reverse(),
  };
}
