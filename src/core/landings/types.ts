/** A place where something from Earth came down in one piece. */
export interface LandingSite {
  /** Stable kebab-case id, used in URLs. Never the same as a body's. */
  id: string;
  name: string;
  /** Another name to find it by: a rover, a lander or a ship. */
  also?: string;
  /** Id of the body it stands on. */
  body: string;
  /** Planetocentric latitude, degrees, north positive. */
  lat: number;
  /** Longitude, degrees, east positive, -180 to 180. */
  lon: number;
  /** Distance from the centre of a body with a measured shape, km. Others use their three axes. */
  fromCentre?: number;
  /** Touchdown in UTC, at the lander and not when the signal reached Earth. Without a time of day where none was found. */
  landed: string;
  /** What to know about that time. */
  timeNote?: string;
  /** The country or company that sent it. */
  from: string;
  /** Name of the region. */
  place: string;
  crewed?: true;
  /** Kilometres driven or walked, and up to when if it was still going. */
  travelled?: readonly [km: number, until?: string];
  /** Samples brought back to Earth, kg. */
  samplesKg?: number;
  /** How far off the published place may be, km. Null when the source does not say. */
  errorKm: number | null;
  /** One or two plain, factual sentences. */
  summary: string;
  /** What is uncertain about the place. */
  note?: string;
  sources: readonly string[];
}
