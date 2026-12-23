import type { Vec3 } from '@/core/math/vec3.ts';

export type BodyKind =
  'star' | 'planet' | 'dwarf-planet' | 'moon' | 'asteroid' | 'comet' | 'spacecraft';

/** One trigonometric term of an IAU rotation model. */
export interface PeriodicTerm {
  /** Argument in degrees: `phase + rate * T`, T in Julian centuries of TDB since J2000. */
  phase: number;
  rate: number;
  /** Optional quadratic part of the argument, degrees per century squared. */
  acceleration?: number;
  /** Amplitudes in degrees: sine for right ascension and W, cosine for declination. */
  ra?: number;
  dec?: number;
  w?: number;
}

/** Rotation in the form published by the IAU Working Group on Cartographic Coordinates (WGCCRE). */
export interface IauRotation {
  model: 'iau';
  /** Pole right ascension, degrees: [constant, per century]. */
  poleRa: readonly [number, number];
  /** Pole declination, degrees: [constant, per century]. */
  poleDec: readonly [number, number];
  /** Prime meridian W, degrees: [constant, per day, per day squared]. */
  w: readonly [number, number, number];
  /** For a body whose spin has changed: the prime meridian from a date on. */
  later?: { from: number; w: readonly [number, number, number] };
  periodic?: readonly PeriodicTerm[];
}

/** Earth uses the IAU 2006 precession and Earth rotation angle instead of the approximate W. */
export interface EarthRotation {
  model: 'earth';
}

/** A body that turns about two axes at once: its short axis goes around a direction that stays, and it turns about that too. */
export interface TumblingRotation {
  model: 'tumbling';
  /** Moments of inertia about its long, its middle and its short axis, compared with the largest. */
  inertia: Readonly<Vec3>;
  /** Where its angular momentum points, degrees on the ecliptic. This stays while nothing pulls on it. */
  momentum: readonly [lon: number, lat: number];
  /** On the epoch, degrees: around the momentum, from there to the short axis, and around the short axis. */
  angles: readonly [around: number, tilt: number, own: number];
  /** TDB days since J2000. */
  epoch: number;
  /** Mean time in which the short axis goes around the momentum once. */
  hours: number;
  /** A planet that it passes so closely that it turns in another way after that. */
  flyby?: {
    /** Gravitational parameter of the planet, km^3/s^2. */
    gm: number;
    /** Closest approach, TDB days since J2000, and where it is then from the planet: ICRF, km and km/s. */
    closest: number;
    position: Readonly<Vec3>;
    velocity: Readonly<Vec3>;
  };
}

export type RotationModel = IauRotation | EarthRotation | TumblingRotation;

export interface RingSystem {
  /** Distances from the planet's centre, km. */
  innerRadius: number;
  outerRadius: number;
  /** File name in public/data/textures: a 1-pixel-high strip from inner to outer edge, alpha = opacity. */
  texture?: string;
  /** Named features, shown in the inspector. */
  color: readonly [number, number, number];
  opacity: number;
}

export interface Atmosphere {
  color: readonly [number, number, number];
  /** Height used for the visible limb glow, km. */
  height: number;
}

export interface BodyAppearance {
  /** Representative sRGB colour, 0..1, for markers, orbits and untextured surfaces. */
  color: readonly [number, number, number];
  /** File name in public/data/textures. Equirectangular, longitude 180W at the left edge. */
  texture?: string;
  /** Night-side emission map (Earth's city lights). */
  nightTexture?: string;
  /** A place on the ground that is drawn sharper when the camera is close: see `tools/missions/build_coast.py`. */
  site?: {
    latitude: number;
    longitude: number;
    texture?: string;
    /** Hills with river beds that are drawn by the app: see `core/missions/titanGround.ts`. */
    rivers?: true;
    /** The land around it is this much lower than the map says, km. */
    lower?: number;
  };
  /** The mission that lands among hills, which are then drawn as well: see `core/missions/southPole.ts`. */
  hills?: 'starship-moon';
  /** Clouds and water: red = cloud cover, green = open water, which reflects the Sun. */
  cloudTexture?: string;
  /** Surface slopes, for shading mountains and craters: red = east, green = north, 0.5 = flat. */
  reliefTexture?: string;
  /** Procedural surface style when there is no freely licensed map. */
  pattern?: 'smooth' | 'cratered' | 'banded' | 'rubble';
  /** The ground, for bodies far from an ellipsoid: a file in public/data/shapes, and km per step in it. */
  shape?: { file: string; step: number };
  rings?: RingSystem;
  atmosphere?: Atmosphere;
  /** What the picture shows, where that differs from what an eye or the given date would show. */
  note?: string;
}

export type SpacecraftRole =
  'station' | 'telescope' | 'probe' | 'earth-science' | 'weather' | 'navigation' | 'communications';

/**
 * Where a spacecraft spends its time, which decides when it comes into view and what path is drawn:
 * low or high around the Earth, near it in space (`near-earth`, up to a few times the distance of
 * the Moon), around the Sun, or on the way out of the solar system.
 */
export type SpacecraftRealm = 'earth' | 'near-earth' | 'sun' | 'outbound';

/** Simple shapes, see scene/spacecraftModels.ts. The first group copies the real layout. */
export type SpacecraftModel =
  | ('iss' | 'tiangong' | 'hubble' | 'webb' | 'voyager' | 'parker')
  | ('telescope' | 'dish' | 'one-wing' | 'two-wings' | 'drum' | 'sphere');

/** What is known about a man-made satellite instead of a pole and a gravity. */
export interface SpacecraftDetails {
  role: SpacecraftRole;
  realm: SpacecraftRealm;
  /** The balance point of Sun and Earth that it loops around, if any. */
  lagrangePoint?: 'L1' | 'L2';
  model: SpacecraftModel;
  /** Date of the launch, or of the first module, UTC. */
  launched: string;
  /** At launch, or today for the stations. Null when no public figure was found. */
  massKg: number | null;
  /** Largest published dimension in metres, and what it measures. */
  size: readonly [metres: number, of: string] | null;
  /** What it keeps facing: the body it circles, its targets in the sky, or the Sun. */
  points: 'earth' | 'sky' | 'sun';
}

export interface BodyDefinition {
  /** Stable kebab-case id, used in URLs. */
  id: string;
  /** NAIF/SPICE integer id, the key used by JPL data products. Negative for spacecraft. */
  naifId: number;
  name: string;
  kind: BodyKind;
  /** Id of the body this one orbits; null for the Sun. */
  parent: string | null;
  /** Gravitational parameter, km^3/s^2. Null when it has not been measured. */
  gm: number | null;
  /**
   * Radii in km. Polar equals equatorial for bodies treated as spheres. Bodies with a longer and a
   * shorter equatorial axis list all three in `axes`, the first towards the prime meridian. `reach`
   * is the distance of the furthest point from the centre, where a measured shape goes beyond that.
   */
  radius: { equatorial: number; polar: number; mean: number; axes?: Vec3; reach?: number };
  /** Null when the spin state is unknown or chaotic (for example Hyperion). */
  rotation: RotationModel | null;
  /** Geometric (visual) albedo, if known. */
  albedo: number | null;
  /** Mean or representative surface (or 1-bar level) temperature in kelvin, if known. */
  temperatureK: number | null;
  /** One plain, factual sentence for the inspector. */
  summary: string;
  appearance: BodyAppearance;
  /** Only for `kind: 'spacecraft'`. */
  spacecraft?: SpacecraftDetails;
  /** Short citations for the numbers above. */
  sources: readonly string[];
}
