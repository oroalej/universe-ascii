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

/** The part of a flight that is told from one centre. */
export interface FlightLeg extends PackTrack {
  /** TDB days since J2000. */
  start: number;
  end: number;
}

/** The path of a whole mission, from launch to end, for all of its craft. Written by tools/missions. */
export interface MissionPack extends Pack {
  id: string;
  source: string;
  tracks: FlightLeg[];
}

export interface EphemerisManifest {
  version: number;
  planets: { source: string; maxErrorKm: number; chunks: Pack[] };
  smallBodies: SmallBodyPack[];
  spacecraft: SpacecraftPack[];
  missions: MissionPack[];
}
