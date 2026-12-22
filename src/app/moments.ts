import type { MotionFrameId } from '@/core/physics/solarMotion.ts';
import { calendarToTdb } from '@/core/time/index.ts';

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
  /** Camera height above the ecliptic in radians, for views centred on the Sun. */
  pitch?: number;
  /** Simulated seconds per second. */
  rate: number;
  motion?: MotionFrameId;
}

const AU = 149_597_870.7;

export const moments: readonly Moment[] = [
  {
    id: 'eclipse-2027',
    title: 'Total solar eclipse, 2 Aug 2027',
    detail: 'The Moon’s shadow crosses Spain, North Africa and Arabia. Greatest near Luxor, Egypt.',
    tdb: calendarToTdb(2027, 8, 2, 9, 40),
    focus: 'earth',
    distance: 24_000,
    seenFrom: 'sun',
    rate: 600,
  },
  {
    id: 'lunar-eclipse-2029',
    title: 'Total lunar eclipse, 26 Jun 2029',
    detail: 'The Moon passes almost centrally through Earth’s shadow for 102 minutes.',
    tdb: calendarToTdb(2029, 6, 26, 1, 0),
    focus: 'moon',
    distance: 8_000,
    seenFrom: 'earth',
    rate: 600,
  },
  {
    id: 'apophis-2029',
    title: 'Apophis passes Earth, 13 Apr 2029',
    detail: 'A 340 m asteroid comes closer than the ring of geostationary satellites.',
    tdb: calendarToTdb(2029, 4, 13, 15, 0),
    focus: 'earth',
    distance: 190_000,
    rate: 1800,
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
    id: 'saturn-edge-2025',
    title: 'Saturn’s rings edge-on, Mar 2025',
    detail: 'Seen from Earth the rings all but vanish, as they do about every 15 years.',
    tdb: calendarToTdb(2025, 3, 23, 16, 0),
    focus: 'saturn',
    seenFrom: 'earth',
    distance: 420_000,
    rate: 3600,
  },
];
