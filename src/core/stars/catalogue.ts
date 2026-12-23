import data from '@/core/stars/stars.json';

/** One planet of another star. Sources and how they were read: tools/stars/README.md. */
export interface Exoplanet {
  id: string;
  letter: string;
  /** Days. */
  period: number;
  /** Half the length of the orbit, au. */
  axis: number;
  /** In radii and masses of the Earth. */
  radius: number;
  mass: number;
  eccentricity: number;
  /** Angle from the line of nodes to the closest point of the planet's own orbit, degrees. */
  periapsis: number;
  /** 90 is edge-on as seen from the Earth. Null when it was not measured. */
  inclination: number | null;
  /** Mean anomaly at J2000, degrees. Null when the place on the orbit was not measured. */
  phase: number | null;
  /** The mass is a lower limit, because only the pull towards us was measured. */
  leastMass: boolean;
  /** The mass is an upper limit: anything heavier would have been noticed. */
  mostMass: boolean;
  /** Nobody has weighed it: the mass is what is usual for its size. */
  massFromSize: boolean;
  /** It passes in front of its star, which is how its size was measured. The others are estimates. */
  transits: boolean;
  /** Later work casts doubt on this planet. */
  disputed: boolean;
  /** Year of the discovery. */
  year: number;
  /**
   * How it was found: by its pull on the speed of its star, by passing in front of it, in a picture,
   * by the sway of its star on the sky, or by the effect on the timing of its sister planets.
   */
  method: string;
  /** Telescope or observatory of the discovery. */
  where: string;
}

/** The orbit of a star around its partner as seen from the Earth. Angles in degrees. */
export interface VisualOrbit {
  /** Years. */
  period: number;
  /** Half the length of the orbit, arcseconds. */
  axis: number;
  eccentricity: number;
  inclination: number;
  /** Position angle of the node. */
  node: number;
  periapsis: number;
  /** Year of the closest approach. */
  closest: number;
}

export interface NearbyStar {
  id: string;
  name: string;
  /** Another name, as used in the list of planets, or a better known one. */
  alias?: string;
  /** Numbers in the Henry Draper and Hipparcos catalogues. */
  hd?: number;
  hip?: number;
  /** Where to look for it in the sky. */
  constellation: string;
  /** Spectral type without the luminosity class. */
  type: string;
  /** Brightness as seen from the Earth; null for objects that only infrared telescopes see. */
  magnitude: number | null;
  /** The brightness is in the wide band of the Gaia telescope instead of visible light. */
  gaia: boolean;
  /** ICRS at J2000, degrees. */
  ra: number;
  dec: number;
  /** Milliarcseconds. */
  parallax: number;
  /** Motion on the sky eastwards and northwards, milliarcseconds per year. */
  motion: readonly number[];
  /** Speed away from us, km/s; negative when it comes closer. Null when it was not measured. */
  radial: number | null;
  /** Id of a partner in a very wide pair, whose motion through space it shares. */
  with?: string;
  /** Kelvin. */
  temperature: number;
  /** Radius, light and mass compared with the Sun. */
  radius: number;
  luminosity: number;
  mass?: number;
  /** Billions of years. */
  age?: number;
  /** Days for one turn. */
  rotation?: number;
  /** Iron compared with the Sun, as a power of ten. */
  metals?: number;
  /** Where temperature and radius come from. `type`: what is usual for the spectral type. */
  source: string;
  /** Known members of the system that are not listed one by one. */
  others: number;
  planets?: readonly Exoplanet[];
  /** A partner with a measured orbit. */
  double?: {
    /** Name of the main star, to tell it from the system. */
    primary: string;
    name: string;
    type: string;
    orbit: VisualOrbit;
    source: string;
    star: { temperature: number; radius: number; mass: number };
  };
}

/** Closest first. */
export const stars: readonly NearbyStar[] = data;

/** What can be visited outside the solar system: a star, its partner, or one of its planets. */
export interface StarPlace {
  id: string;
  name: string;
  star: NearbyStar;
  planet: Exoplanet | null;
  /** True for the partner in a double star. */
  partner: boolean;
}

export const planetName = (star: NearbyStar, planet: Exoplanet): string =>
  `${star.name} ${planet.letter}`;

/** Everything in the system of a star, the main star first. */
export function placesOf(star: NearbyStar): StarPlace[] {
  const places: StarPlace[] = [
    { id: star.id, name: star.name, star, planet: null, partner: false },
  ];
  if (star.double) {
    places.push({
      id: partnerId(star),
      name: star.double.name,
      star,
      planet: null,
      partner: true,
    });
  }
  for (const planet of star.planets ?? []) {
    places.push({ id: planet.id, name: planetName(star, planet), star, planet, partner: false });
  }
  return places;
}

const partnerId = (star: NearbyStar): string => `${star.id}-b`;

const places = new Map(stars.flatMap(placesOf).map((place) => [place.id, place]));
export const allStarPlaces: readonly StarPlace[] = [...places.values()];
export const starPlace = (id: string): StarPlace | undefined => places.get(id);

/** Gliese 581 is the same star as GJ 581. */
const shortGliese = (text: string): string => text.toLowerCase().replace(/^gliese(?= )/, 'gj');

/** Whether a search finds this place, by its own name or by the one in the list of planets. */
export function starMatches({ id, name, star, planet }: StarPlace, query: string): boolean {
  const alias = star.alias && `${star.alias}${planet ? ` ${planet.letter}` : ''}`;
  const wanted = shortGliese(query);
  return [name, id, alias].some((text) => text && shortGliese(text).includes(wanted));
}
