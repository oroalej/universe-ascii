/**
 * What stood around the launch pad of Apollo 11, in m from the middle of the rocket: up from the pad, east and north.
 * Sizes: NASA SP-4204, "Moonport", with its appendix B; NASA, "Launch Complex 39, Pads A and B"; apollomaniacs.com. The
 * buildings are where maps show them, and what is inside the fence is a sketch.
 */

/** The rocket and the tower are there from so many seconds before 13:32:00 UTC on. */
export const COUNTDOWN_SECONDS = 60;

/** Height of the pad above the ground around it. */
export const PAD_HEIGHT = 12;

export const pad = {
  /** Half its width and half its length, which goes to the north. */
  half: [49.5, 59.5],
  trench: { wide: 18, long: 137 },
  deflector: { high: 12, wide: 15, long: 23 },
  /** The crawler drove up with one pair of tracks on each side of the trench. */
  lanes: { from: 9, wide: 12 },
  /** It climbs 5 in 100. */
  ramp: 240,
} as const;

/** The road of the crawler, from the Vehicle Assembly Building to the ramp: east and north. */
export const crawlerway: readonly (readonly [east: number, north: number])[] = [
  [-4420, -2470],
  [-900, -760],
  [-420, -660],
  [-140, -560],
  [-20, -420],
  [0, -299],
];

export type LandmarkId = 'assembly' | 'service' | 'pad-b' | 'oxygen' | 'hydrogen';

export const landmarks: readonly {
  id: LandmarkId;
  name: string;
  /** Of its foot. */
  place: readonly [east: number, north: number];
  height: number;
}[] = [
  { id: 'assembly', name: 'Vehicle Assembly Building', place: [-4545, -2470], height: 160 },
  { id: 'service', name: 'Service structure', place: [-1830, -1300], height: 125 },
  { id: 'pad-b', name: 'Launch pad B', place: [-1610, 2090], height: 14 },
  { id: 'oxygen', name: 'Liquid oxygen', place: [-290, 285], height: 22 },
  { id: 'hydrogen', name: 'Liquid hydrogen', place: [290, 285], height: 22 },
];

/**
 * The nine arms of the tower: height above the platform, and when they swing back, in s after 13:32:00 UTC. Four had
 * done so before the replay begins, and the others go with the rocket.
 */
export const arms: readonly { height: number; swings: number | null }[] = [
  { height: 18.3, swings: null },
  { height: 36.6, swings: null },
  { height: 41, swings: null },
  { height: 46.5, swings: 0.6 },
  { height: 63.5, swings: 0.6 },
  { height: 68.5, swings: 0.6 },
  { height: 82.3, swings: 0.6 },
  { height: 94.5, swings: 0.6 },
  { height: 98.5, swings: null },
];
/** Seconds that an arm takes. */
export const ARM_SECONDS = 7.5;
