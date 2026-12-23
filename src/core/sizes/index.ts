import { bodyById } from '@/core/bodies/index.ts';
import type { BodyDefinition } from '@/core/bodies/types.ts';
import { AU_KM, GM_SUN, SPEED_OF_LIGHT_KMS, TAU } from '@/core/constants.ts';
import { BLACK_HOLE, SHADOW } from '@/core/galaxy/sagittariusA.ts';
import { stars } from '@/core/stars/catalogue.ts';
import { SUN_RADIUS_KM } from '@/core/stars/position.ts';

/** G M / c^2 for the mass of the Sun, km. */
const SUN_GRAVITATIONAL_RADIUS_KM = GM_SUN / SPEED_OF_LIGHT_KMS ** 2;
const inSuns = ({ gm }: BodyDefinition): number => gm! / GM_SUN;

export type SizeKind = 'planet' | 'star' | 'black-hole' | 'orbits';

/** Something in the line-up. */
export interface SizeEntry {
  id: string;
  name: string;
  /** For a narrow place, where the name is long. */
  short?: string;
  kind: SizeKind;
  /** What it is, in a few words. */
  type: string;
  /**
   * Half its width, km. For a black hole that is the point of no return, if it does not spin. For
   * the solar system it is the orbit of Neptune.
   */
  radius: number;
  /** Lowest and highest value of the measurement: radii of the Sun, or its masses for a black hole. */
  range?: readonly [low: number, high: number];
  /** Compared with the Sun. */
  mass?: number;
  /** Lowest and highest mass of a star, where only a range is known. */
  masses?: readonly [low: number, high: number];
  /** Of the surface, kelvin. */
  temperature?: number;
  /** From the Earth, light-years. */
  lightYears?: number;
  /** Years that its light has travelled, for places so far away that space has grown meanwhile. */
  lightAge?: number;
  text: string;
  /** How sure the size is, and how it was found. */
  measured: string;
  /** What is known about how it looks from close by. */
  looks?: string;
  sources: readonly string[];
}

/** Radius of the point of no return of a black hole that does not spin, km: Schwarzschild 1916. */
export const horizonRadius = (suns: number): number => 2 * SUN_GRAVITATIONAL_RADIUS_KM * suns;
/** Radius of the dark disc that a black hole shows, compared with its point of no return. */
export const SHADOW_TO_HORIZON = SHADOW / 2;
/** Time for one lap on the innermost steady orbit around a black hole that does not spin, seconds. */
export const lapSeconds = (suns: number): number =>
  (TAU * 6 ** 1.5 * SUN_GRAVITATIONAL_RADIUS_KM * suns) / SPEED_OF_LIGHT_KMS;

/**
 * Mean distance of the planets from the Sun, au: Standish & Williams, Approximate Positions of the
 * Planets, table 1, JPL.
 */
export const planetOrbits = [
  { id: 'mercury', axis: 0.38709927 },
  { id: 'venus', axis: 0.72333566 },
  { id: 'earth', axis: 1.00000261 },
  { id: 'mars', axis: 1.52371034 },
  { id: 'jupiter', axis: 5.202887 },
  { id: 'saturn', axis: 9.53667594 },
  { id: 'uranus', axis: 19.18916464 },
  { id: 'neptune', axis: 30.06992276 },
] as const;

/** The furthest planet that something this large would swallow if it stood where the Sun is. */
export function swallows(km: number): (typeof planetOrbits)[number]['id'] | null {
  return planetOrbits.findLast(({ axis }) => axis * AU_KM < km)?.id ?? null;
}

const CATALOGUE = 'Radius and mass: the catalogue of this app, see its own page';
const LMC = 163_000;

const planet = (id: string, type: string, text: string): SizeEntry => {
  const body = bodyById(id)!;
  return {
    ...{ id: `size-${id}`, name: body.name, kind: 'planet', type, text },
    radius: body.radius.mean,
    mass: inSuns(body),
    measured: 'Known to within a kilometre or so, from spacecraft.',
    sources: [CATALOGUE, ...body.sources],
  };
};

const star = (entry: Omit<SizeEntry, 'kind' | 'radius'> & { suns: number }): SizeEntry => {
  const { suns, ...rest } = entry;
  return { ...rest, kind: 'star', radius: suns * SUN_RADIUS_KM };
};

const hole = (entry: Omit<SizeEntry, 'kind' | 'radius'> & { mass: number }): SizeEntry => ({
  ...entry,
  kind: 'black-hole',
  radius: horizonRadius(entry.mass),
});

const sirius = stars.find(({ id }) => id === 'sirius')!;

/** From small to large. */
export const sizes: readonly SizeEntry[] = [
  hole({
    id: 'size-gaia-bh3',
    name: 'Gaia BH3',
    type: 'Black hole left by a star',
    mass: 32.7,
    range: [31.88, 33.52],
    lightYears: 1926,
    text: 'The heaviest black hole known in the Milky Way that was once a star. It is less than 200 km wide. It gives off no light and was found because a star circles it.',
    measured:
      'The mass comes from the orbit of its star, which the Gaia satellite followed for years.',
    sources: ['Mass and distance: Gaia Collaboration, Panuzzo et al. 2024, A&A 686, L2'],
  }),
  planet('earth', 'Planet', 'Our home, for scale.'),
  planet(
    'jupiter',
    'Largest planet around the Sun',
    'The largest planet around the Sun, and still only a tenth as wide as the Sun.',
  ),
  star({
    id: 'size-sun',
    name: 'Sun',
    type: 'Yellow star, type G2',
    suns: 1,
    mass: 1,
    temperature: 5772,
    text: 'Our star. Everything here is compared with it, so keep an eye on it: it soon becomes a dot.',
    measured: 'The radius that astronomers agreed on as a unit.',
    looks:
      'The surface is a map from photos in ultraviolet light. The net of bubbles about 30,000 km wide and the threads on top are drawn at their real size, but not where they really were.',
    sources: [
      'Radius and temperature: IAU 2015 Resolution B3',
      'Bubbles: Rieutord & Rincon 2010, Living Reviews in Solar Physics 7, 2',
    ],
  }),
  star({
    id: 'size-sirius',
    name: 'Sirius A',
    type: 'White star, type A1',
    suns: sirius.radius,
    range: [1.7053, 1.7235],
    mass: sirius.mass,
    temperature: sirius.temperature,
    lightYears: 8.7,
    text: 'The brightest star in our night sky. It is not very large, only close and hot.',
    measured: 'Its width on the sky was measured with telescopes that work together.',
    sources: ['Radius, mass and temperature: Bond et al. 2017, ApJ 840, 70'],
  }),
  hole({
    id: 'size-sagittarius-a',
    name: 'Sagittarius A*',
    type: 'Black hole at the centre of the Milky Way',
    mass: BLACK_HOLE.mass,
    range: [4.285e6, 4.309e6],
    lightYears: 27_000,
    text: 'The black hole at the centre of our Galaxy weighs as much as four million Suns, but many stars are wider.',
    measured: 'The mass comes from the orbits of the stars around it, to better than one percent.',
    looks:
      'We probably look at its gas from fairly far above: a tilt of more than 50 degrees is unlikely. It is drawn with 32.',
    sources: [
      'Mass and distance: GRAVITY Collaboration 2022, A&A 657, L12',
      'Tilt: Event Horizon Telescope Collaboration 2022, ApJL 930, L16',
    ],
  }),
  star({
    id: 'size-r136a1',
    name: 'R136a1',
    type: 'Heaviest star known',
    suns: 39.2,
    masses: [180, 340],
    temperature: 46_000,
    lightYears: LMC,
    text: 'The heaviest star known. It shines as bright as six or seven million Suns, and blows itself away in a strong wind. The heaviest stars are not the widest: those are lighter ones that have swollen.',
    measured:
      'Worked out from its brightness and temperature. Published masses run from about 180 to 340 Suns.',
    looks: 'Its wind blows at 3,150 km/s and is full of lumps, which is why it looks torn here.',
    sources: [
      'Radius and temperature: Bestenlehner et al. 2020, MNRAS 499, 1918',
      'Wind: Brands et al. 2022, A&A 663, A36',
      'Mass: the same, 215 Suns, and Keszthelyi et al. 2025, A&A 700, A186, 291 Suns',
    ],
  }),
  star({
    id: 'size-aldebaran',
    name: 'Aldebaran',
    type: 'Orange giant, type K5',
    suns: 44.2,
    range: [43.3, 45.1],
    mass: 1.16,
    temperature: 3900,
    lightYears: 65,
    text: 'The red eye of the Bull. It weighs hardly more than the Sun, but has swollen because the hydrogen in its core is used up. The Sun will swell like this too, in billions of years.',
    measured:
      'Measured when the Moon passed in front of it, and with telescopes that work together.',
    sources: ['Radius, mass and temperature: Farr et al. 2018, ApJL 865, L20'],
  }),
  star({
    id: 'size-rigel',
    name: 'Rigel',
    type: 'Blue supergiant, type B8',
    suns: 78.9,
    range: [71.5, 86.3],
    mass: 23,
    temperature: 12_100,
    lightYears: 861,
    text: 'The bright blue foot of Orion. Where the Sun is, it would almost reach Mercury.',
    measured: 'Its width on the sky is known well. Its distance is less certain.',
    looks:
      'Its wind is uneven: something like a single arm close to the star seems to turn with it.',
    sources: [
      'Arm: Chesneau et al. 2014, A&A, doi 10.1051/0004-6361/201322894',
      'Radius: Moravveji et al. 2012, ApJ 747, 108, from the width measured by Aufdenberg et al. 2008',
      'Mass and temperature: Przybilla et al. 2010, A&A 517, A38',
    ],
  }),
  hole({
    id: 'size-andromeda',
    name: 'Andromeda’s black hole',
    short: 'Andromeda’s hole',
    type: 'Black hole at the centre of the Andromeda Galaxy',
    mass: 1.4e8,
    range: [1.1e8, 2.3e8],
    lightYears: 2.48e6,
    text: 'The large galaxy next door has a black hole 30 times heavier than ours. This is about where black holes catch up with the largest stars.',
    measured: 'The mass comes from the speed of the stars around it.',
    sources: ['Mass: Bender et al. 2005, ApJ 631, 280', 'Distance: Li et al. 2021, ApJ 920, 84'],
  }),
  star({
    id: 'size-antares',
    name: 'Antares',
    type: 'Red supergiant, type M1',
    suns: 680,
    masses: [10, 20],
    temperature: 3660,
    lightYears: 554,
    text: 'The red heart of the Scorpion.',
    measured: 'Its width on the sky is known well. Its distance is only known to about 17%.',
    looks:
      'Its surface and air were mapped in 2014: huge clumps of gas rise and fall out to 1.7 times its radius.',
    sources: [
      'Radius, mass and temperature: Ohnaka et al. 2013, A&A 555, A24',
      'Clumps: Ohnaka et al. 2017, Nature 548, 310',
    ],
  }),
  star({
    id: 'size-betelgeuse',
    name: 'Betelgeuse',
    type: 'Red supergiant, type M2',
    suns: 764,
    range: [702, 880],
    masses: [16.5, 19],
    temperature: 3600,
    lightYears: 548,
    text: 'The red shoulder of Orion. It will explode one day, probably within a hundred thousand years. Until then its surface boils in bubbles wider than half of its own radius.',
    measured: 'From how it pulsates, together with its width on the sky.',
    looks:
      'Models show a few bubbles of 400 to 500 Suns at a time, with smaller ones of 50 to 100 Suns inside.',
    sources: [
      'Sizes of the bubbles: Chiavassa et al. 2009, A&A 506, 1351',
      'Radius, mass, distance: Joyce et al. 2020, ApJ 902, 63',
      'Temperature: Levesque & Massey 2020, ApJL 891, L37',
      'Bubbles: López Ariste et al. 2018, A&A 620, A199',
    ],
  }),
  star({
    id: 'size-vy-canis-majoris',
    name: 'VY Canis Majoris',
    type: 'Red hypergiant, type M4',
    suns: 1420,
    range: [1300, 1540],
    masses: [9, 25],
    temperature: 3490,
    lightYears: 3816,
    text: 'One of the largest stars in the Milky Way. It throws off so much gas and dust that it hides behind its own clouds.',
    measured: 'Its width on the sky and its distance were both measured directly, which is rare.',
    looks:
      'The big clumps that it threw off between about 1930 and 1950 are now far outside this picture. The dust close to it is an example.',
    sources: [
      'Clumps: Humphreys et al. 2024, arXiv 2401.14467',
      'Radius and temperature: Wittkowski et al. 2012, A&A 540, L12',
      'Mass: Wikipedia, “VY Canis Majoris”, read in December 2026',
    ],
  }),
  star({
    id: 'size-woh-g64',
    name: 'WOH G64',
    type: 'Red supergiant, type M5, with a small companion',
    suns: 1540,
    range: [1463, 1617],
    mass: 20,
    temperature: 3400,
    lightYears: LMC,
    text: 'Perhaps the largest star known, in a small galaxy next to ours. Theory says that stars can hardly get any larger.',
    measured:
      'Worked out from its brightness and temperature in 2009. The star has changed since then: one team calls it a yellow star half as wide, another still finds a red supergiant. The famous UY Scuti was once given 1,700 Suns, but it is closer than thought and has about 909. Stephenson 2-18 is often listed with 2,150, but its distance may be wrong by half.',
    looks:
      'A photo from 2024 shows an egg of dust around it, about 13 times as long and 9 times as wide as the star. That would fill this picture, so only a little dust is drawn.',
    sources: [
      'Dust: Ohnaka et al. 2024, A&A, doi 10.1051/0004-6361/202451820',
      'Radius and temperature: Levesque et al. 2009, AJ 137, 4744',
      'Changes since: Muñoz-Sanchez et al. 2026, Nature Astronomy; van Loon & Ohnaka 2026, MNRAS, doi 10.1093/mnras/stag012',
      'UY Scuti: Healy et al. 2024, MNRAS 529, 3630. Stephenson 2-18: Wikipedia, “List of largest stars”, read in December 2026',
    ],
  }),
  {
    id: 'size-solar-system',
    name: 'Solar system',
    kind: 'orbits',
    type: 'The eight planets on their orbits',
    radius: planetOrbits.at(-1)!.axis * AU_KM,
    text: 'The orbits of all the planets around the Sun, with Neptune on the outside. No star is this large. The next black holes are.',
    measured:
      'The circles have the mean distance of each planet. The real orbits are slightly oval. The planets stand in the direction where they are on this date, and are drawn as dots.',
    sources: ['Orbits: Standish & Williams, Approximate Positions of the Planets, JPL'],
  },
  hole({
    id: 'size-m87',
    name: 'M87*',
    type: 'Black hole at the centre of the galaxy Messier 87',
    mass: 6.5e9,
    range: [5.8e9, 7.2e9],
    lightYears: 54.8e6,
    text: 'The first black hole that was ever photographed, in 2017. The orbits of all the planets would fit inside.',
    measured:
      'The mass comes from the size of the ring in the picture, and from the stars around it.',
    looks:
      'It shoots out a jet that points almost at us, 17 degrees off. The jet is brightest along its edges, so it looks like a blue veil around the ring. Its real colour is not known this close to the hole.',
    sources: [
      'Jet: Lu et al. 2023, Nature 616, 686',
      'Mass and distance: Event Horizon Telescope Collaboration 2019, ApJL 875, L6',
    ],
  }),
  hole({
    id: 'size-cosmic-horseshoe',
    name: 'Cosmic Horseshoe',
    type: 'Black hole in a galaxy that bends the light of another one',
    mass: 10 ** 10.56,
    range: [10 ** 10.42, 10 ** 10.7],
    lightAge: 4.7e9,
    text: 'One of the heaviest black holes whose pull on the stars around them was measured. Its galaxy bends the light of another one behind it into a horseshoe.',
    measured:
      'The mass comes from the speed of the stars and from the bent light. It may be about a quarter lower or a third higher. The one in the galaxy Holmberg 15A was measured at about 40 billion Suns.',
    sources: [
      'Mass: Melo-Carneiro et al. 2025, MNRAS, doi 10.1093/mnras/staf1036',
      'Holmberg 15A: Mehrgan et al. 2019, ApJ 887, 195',
    ],
  }),
  hole({
    id: 'size-ton-618',
    name: 'TON 618',
    type: 'Black hole of a quasar',
    mass: 10 ** 10.61,
    lightAge: 10.8e9,
    text: 'Often called the largest black hole known. So much hot gas falls towards it that its light drowns out the whole galaxy around it.',
    measured:
      'An estimate from the light of the gas around it, which can be off by a factor of two or more. An older one gives 66 billion Suns. Phoenix A is sometimes listed with 100 billion, but that comes from a model and nobody has measured it.',
    looks:
      'Gas that falls in this fast piles up in a flat, dense disc, white-hot near the middle. It hides what is behind it. The bright band above the hole is the far side of the disc, bent into view.',
    sources: [
      'Disc: Shakura & Sunyaev 1973, A&A 24, 337',
      'Mass: Ge et al. 2019, AJ 157, 148. The older one: Shemmer et al. 2004, ApJ 614, 547',
      'Phoenix A: Brockamp et al. 2016, A&A 585, A153',
      'Largest possible, about 50 billion Suns for most: King 2016, MNRAS 456, L109',
    ],
  }),
];

const byId = new Map(sizes.map((entry) => [entry.id, entry]));
export const sizeEntry = (id: string): SizeEntry | undefined => byId.get(id);

/** Radii in which there is something to see: a black hole is surrounded by glowing gas. */
const ROOM: Record<SizeKind, number> = { planet: 1, star: 1, orbits: 1, 'black-hole': 4 };
/** Half the width that an entry takes up in the line, km. */
export const roomOf = ({ kind, radius }: SizeEntry): number => ROOM[kind] * radius;
/** Space between two neighbours, in half widths of the larger one. */
const GAP = 0.12;

/** Where the middle of each entry is along the line, km from the Sun. The larger, the further right. */
export const placeInLine: ReadonlyMap<string, number> = (() => {
  let edge = 0;
  const places = sizes.map((entry) => {
    const room = roomOf(entry);
    const place = edge + (1 + GAP) * room;
    edge = place + room;
    return [entry.id, place] as const;
  });
  const sun = new Map(places).get('size-sun')!;
  return new Map(places.map(([id, place]) => [id, place - sun]));
})();
