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
  periodic?: readonly PeriodicTerm[];
}

/** Earth uses the IAU 2006 precession and Earth rotation angle instead of the approximate W. */
export interface EarthRotation {
  model: 'earth';
}

export type RotationModel = IauRotation | EarthRotation;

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
  /** Clouds and water: red = cloud cover, green = open water, which reflects the Sun. */
  cloudTexture?: string;
  /** Surface slopes, for shading mountains and craters: red = east, green = north, 0.5 = flat. */
  reliefTexture?: string;
  /** Procedural surface style when there is no freely licensed map. */
  pattern?: 'smooth' | 'cratered' | 'banded';
  rings?: RingSystem;
  atmosphere?: Atmosphere;
  /** What the picture shows, where that differs from what an eye or the given date would show. */
  note?: string;
}

export type SpacecraftRole =
  'station' | 'telescope' | 'earth-science' | 'weather' | 'navigation' | 'communications';

/** Simple shapes, see scene/spacecraftModels.ts. Only the stations and Hubble copy the real layout. */
export type SpacecraftModel =
  'iss' | 'tiangong' | 'hubble' | 'telescope' | 'one-wing' | 'two-wings' | 'drum' | 'sphere';

/** What is known about a man-made satellite instead of a pole and a gravity. */
export interface SpacecraftDetails {
  role: SpacecraftRole;
  model: SpacecraftModel;
  /** Date of the launch, or of the first module, UTC. */
  launched: string;
  /** At launch, or today for the stations. Null when no public figure was found. */
  massKg: number | null;
  /** Largest published dimension in metres, and what it measures. */
  size: readonly [metres: number, of: string] | null;
  /** What it keeps facing: the ground, its targets in the sky, or the Sun. */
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
  /** Radii in km. Polar equals equatorial for bodies treated as spheres. */
  radius: { equatorial: number; polar: number; mean: number };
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
