/** Shape of public/data/ephemeris/manifest.json, written by tools/ephemeris. */
export interface PackTrack {
  id: string;
  /** 'ssb' (solar system barycentre) or a body id. */
  center: string;
  /** Position of the first value, in doubles. */
  offset: number;
  segments: number;
  terms: number;
}

export interface Pack {
  file: string;
  /** TDB days since J2000. */
  start: number;
  end: number;
  tracks: PackTrack[];
}

export interface SmallBodyPack extends Pack {
  source: string;
  fromYear: number;
  toYear: number;
}

/** The path of a telescope or probe. It starts soon after the launch. */
export interface SpacecraftPack extends Pack {
  source: string;
}

export interface EphemerisManifest {
  version: number;
  planets: { source: string; maxErrorKm: number; chunks: Pack[] };
  smallBodies: SmallBodyPack[];
  spacecraft: SpacecraftPack[];
}
