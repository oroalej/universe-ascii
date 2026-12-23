import { GRAVITATIONAL_SECONDS } from '@/core/galaxy/sagittariusA.ts';
import { fallSpeed } from '@/core/gravity/bentLight.ts';

/**
 * Falling into a black hole that does not spin, straight down and from rest far away.
 *
 * Lengths are in G M / c^2 and times in G M / c^3, unless a name says seconds. The clock on board is also the time of
 * Painleve 1921 and Gullstrand 1922, in which space can be pictured as a river that carries everything inwards:
 * Hamilton & Lisle 2008, Am. J. Phys. 76, 519.
 */

/** Time on board until the end, from a distance: 4/3 from the horizon. */
export const timeLeft = (r: number): number => (Math.SQRT2 / 3) * r ** 1.5;
export const radiusAt = (left: number): number => ((3 * left) / Math.SQRT2) ** (2 / 3);

/** How long after the start light arrives far away that was sent out at `r`, up to a constant: the way of light and of the fall. */
export function arrivalOf(r: number): number {
  const x = Math.sqrt(r / 2);
  return -timeLeft(r) - 4 * ((x * x) / 2 + x + Math.log(x - 1));
}
/** From where light was sent that arrives then. */
export function sentFrom(arrival: number, start: number): number {
  let [low, high] = [-60, Math.log(start - 2)];
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (arrivalOf(2 + Math.exp(middle)) > arrival) low = middle;
    else high = middle;
  }
  return 2 + Math.exp((low + high) / 2);
}

/** Standard gravity, m/s^2: 3rd CGPM, 1901. */
const GEE = 9.80665;
/** Height of a person, m, and the pull at which it starts to hurt, m/s^2: Gott & Freedman 2003, arXiv astro-ph/0308325. */
export const PERSON = { height: 1.8, hurts: 98 } as const;
/**
 * The pull that takes a body apart, m/s^2 between head and feet: a cut in the middle then bears 100 atmospheres, for the
 * 75 kg and 0.2 x 0.2 m of Misner, Thorne & Wheeler 1973, Gravitation, section 32.6.
 */
export const BREAKS = (1.01325e7 * 8 * 0.2 * 0.2) / 75;

/** How much stronger the pull is at the feet than at the head, m/s^2, some seconds before the end. It does not depend on the mass. */
export const stretchAt = (seconds: number, height: number = PERSON.height): number =>
  ((4 / 9) * height) / (seconds * seconds);
/** The other way round. */
export const secondsBefore = (stretch: number, height: number = PERSON.height): number =>
  Math.sqrt(((4 / 9) * height) / stretch);
export const inGees = (acceleration: number): number => acceleration / GEE;

/**
 * What the tide does to a ring of loose things that were at rest around you, once only `share` of the time is left that
 * there was then: how much longer it is towards the hole, and how much narrower across. The solution of the equation of
 * geodesic deviation, x'' = 4 x / (9 t^2) and -2 x / (9 t^2).
 */
export function tideOn(share: number): { long: number; wide: number } {
  return {
    long: 0.2 * share ** (4 / 3) + 0.8 * share ** (-1 / 3),
    wide: 2 * share ** (1 / 3) - share ** (2 / 3),
  };
}

/** How fast a clock ticks that hovers there with a rocket, compared with one far away. 0 at the horizon. */
export const hoverPace = (r: number): number => Math.sqrt(Math.max(0, 1 - 2 / r));
/** How fast a far clock seems to tick, straight behind somebody who falls. 1/2 at the horizon. */
export const behindPace = (r: number): number => 1 / (1 + fallSpeed(r));
/** The speed that light sent straight outwards makes against the fall, in units of that of light. Below 0 it is carried in. */
export const outwardLight = (r: number): number => 1 - fallSpeed(r);

/** The same fall into other black holes. */
export function fallInto(suns: number, ownSuns: number) {
  const seconds = (GRAVITATIONAL_SECONDS * suns) / ownSuns;
  const inside = timeLeft(2) * seconds;
  const hurts = secondsBefore(PERSON.hurts);
  return {
    /** Seconds from the horizon to the end. */
    inside,
    /** Pull between head and feet at the horizon, m/s^2. */
    stretch: stretchAt(inside),
    /** Where it starts to hurt, in radii of the horizon. */
    hurtsAt: radiusAt(hurts / seconds) / 2,
  };
}
